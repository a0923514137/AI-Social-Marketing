create table app_private.social_oauth_states (
state_hash text primary key check(state_hash ~ '^[a-f0-9]{64}$'),
user_id uuid not null references public.app_members(user_id) on delete cascade,
platform text not null check(platform in ('facebook','instagram','threads')),
expires_at timestamptz not null,
created_at timestamptz not null default now());
alter table app_private.social_oauth_states enable row level security;
revoke all on app_private.social_oauth_states from public,anon,authenticated;
grant select,insert,delete on app_private.social_oauth_states to service_role;
create function app_private.consume_social_oauth_state(p_hash text,p_platform text)
returns table(user_id uuid,platform text)
language sql security invoker set search_path='' as $$
delete from app_private.social_oauth_states s
where s.state_hash=p_hash and s.platform=p_platform and s.expires_at>now()
returning s.user_id,s.platform
$$;
revoke all on function app_private.consume_social_oauth_state(text,text) from public,anon,authenticated;
grant execute on function app_private.consume_social_oauth_state(text,text) to service_role;