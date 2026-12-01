create table app_private.social_credentials (
user_id uuid not null, platform text not null, account_id text not null,
ciphertext text not null check(length(ciphertext)>0),
key_version text not null check(length(key_version)>0),
updated_at timestamptz not null default now(),
primary key(user_id,platform,account_id),
foreign key(user_id,platform,account_id) references public.app_social_accounts(user_id,platform,account_id) on delete cascade);
alter table app_private.social_credentials enable row level security;
revoke all on app_private.social_credentials from public,anon,authenticated;
grant select,insert,update,delete on app_private.social_credentials to service_role;