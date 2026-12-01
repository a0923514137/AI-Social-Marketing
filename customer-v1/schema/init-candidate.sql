-- C03 candidate: fresh database only; not yet tested. No customer data.

begin;

set local search_path = public, pg_catalog;
set local lock_timeout = '10s';
select pg_advisory_xact_lock(hashtextextended('customer-v1:init', 0));

do $guard$
begin
  if exists (select 1 from pg_catalog.pg_tables where schemaname = 'public')
     or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'social_%')
     or exists (select 1 from pg_catalog.pg_namespace where nspname='customer_install') then
    raise exception 'Initialization requires a fresh project; use resume or reviewed migration';
  end if;
  if to_regclass('cron.job') is null then
    raise exception 'pg_cron required';
  end if;
  if exists (select 1 from cron.job where active) then
    raise exception 'Active schedules detected';
  end if;
end;
$guard$;

create schema customer_install;
revoke all on schema customer_install from public, anon, authenticated, service_role;
create table customer_install.schema_versions (
  version integer primary key check (version > 0),
  migration text not null unique,
  installed_at timestamptz not null default now()
);
alter table customer_install.schema_versions enable row level security;
revoke all on customer_install.schema_versions from public, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION public.social_keyword_key(value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$ select lower(btrim(normalize(value, NFKC))) $function$
;

create table public.r54_reply_claims (
platform text not null,
comment_id text not null,
post_id text not null,
rule_id bigint,
state text default 'reserved'::text not null,
response_id text,
error_code text,
created_at timestamp with time zone default now() not null,
updated_at timestamp with time zone default now() not null
);

create table public.r54_reply_controls (
platform text not null,
send_enabled boolean default false not null,
updated_at timestamp with time zone default now() not null
);

create table public.social_admin_drafts (
actor text not null,
chat text not null,
phase text not null,
keyword text,
reply_text text,
keyword_id uuid,
revision uuid,
nonce uuid default gen_random_uuid() not null,
expires_at timestamp with time zone default (now() + '00:15:00'::interval) not null
);

create table public.social_admin_updates (
actor text not null,
chat text not null,
update_id bigint not null,
result jsonb not null
);

create table public.social_comment_notifications (
platform text not null,
comment_id text not null,
created_at timestamp with time zone default now() not null,
state text default 'claimed'::text not null
);

create table public.social_keyword_posts (
platform text not null,
post_id text not null,
keyword_id uuid not null
);

create table public.social_keywords (
id uuid default gen_random_uuid() not null,
keyword text not null,
keyword_key text generated always as (social_keyword_key(keyword)) stored,
reply_text text not null,
global_enabled boolean default false not null,
revision uuid default gen_random_uuid() not null
);

create table public.social_notification_switch (
singleton boolean default true not null,
enabled boolean default true not null,
activated_at timestamp with time zone not null,
last_update bigint default '-1'::integer not null
);

create table public.social_reply_switch (
singleton boolean default true not null,
enabled boolean default false not null,
activated_at timestamp with time zone
);

alter table r54_reply_claims add constraint r54_reply_claims_pkey PRIMARY KEY (platform, comment_id);

alter table r54_reply_claims add constraint r54_reply_claims_state_check CHECK ((state = ANY (ARRAY['reserved'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));

alter table r54_reply_controls add constraint r54_reply_controls_pkey PRIMARY KEY (platform);

alter table r54_reply_controls add constraint r54_reply_controls_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));

alter table social_admin_drafts add constraint social_admin_drafts_pkey PRIMARY KEY (actor, chat);

alter table social_admin_updates add constraint social_admin_updates_pkey PRIMARY KEY (actor, chat, update_id);

alter table social_comment_notifications add constraint social_comment_notifications_pkey PRIMARY KEY (platform, comment_id);

alter table social_comment_notifications add constraint social_comment_notifications_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));

alter table social_comment_notifications add constraint social_comment_notifications_state_check CHECK ((state = ANY (ARRAY['claimed'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));

alter table social_keyword_posts add constraint social_keyword_posts_pkey PRIMARY KEY (platform, post_id, keyword_id);

alter table social_keyword_posts add constraint social_keyword_posts_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));

alter table social_keyword_posts add constraint social_keyword_posts_post_id_check CHECK ((post_id <> ''::text));

alter table social_keywords add constraint social_keywords_keyword_key_check CHECK ((keyword_key <> ''::text));

alter table social_keywords add constraint social_keywords_keyword_key_key UNIQUE (keyword_key);

alter table social_keywords add constraint social_keywords_pkey PRIMARY KEY (id);

alter table social_keywords add constraint social_keywords_reply_text_check CHECK (((char_length(btrim(reply_text)) >= 1) AND (char_length(btrim(reply_text)) <= 500)));

alter table social_notification_switch add constraint social_notification_switch_pkey PRIMARY KEY (singleton);

alter table social_notification_switch add constraint social_notification_switch_singleton_check CHECK (singleton);

alter table social_reply_switch add constraint social_reply_switch_check CHECK (((NOT enabled) OR (activated_at IS NOT NULL)));

alter table social_reply_switch add constraint social_reply_switch_pkey PRIMARY KEY (singleton);

alter table social_reply_switch add constraint social_reply_switch_singleton_check CHECK (singleton);

alter table r54_reply_claims add constraint r54_reply_claims_platform_fkey FOREIGN KEY (platform) REFERENCES r54_reply_controls(platform);

alter table social_keyword_posts add constraint social_keyword_posts_keyword_id_fkey FOREIGN KEY (keyword_id) REFERENCES social_keywords(id) ON DELETE CASCADE;

CREATE INDEX social_keyword_posts_keyword_idx ON public.social_keyword_posts USING btree (keyword_id);

CREATE OR REPLACE FUNCTION public.social_admin_apply(p_action text, p_keyword text, p_reply text, p_id uuid DEFAULT NULL::uuid, p_revision uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_action in ('on','off') then
    update public.social_reply_switch
      set enabled = p_action = 'on',
          activated_at = case when p_action = 'on' and not enabled then clock_timestamp() else activated_at end
      where singleton;
    return p_action;
  end if;
  if p_action in ('add','edit') and
      (p_reply is null or char_length(btrim(p_reply)) not between 1 and 500) then return 'invalid'; end if;
  if p_id is null and
      (p_keyword is null or char_length(public.social_keyword_key(p_keyword)) not between 1 and 100) then
    return 'invalid';
  end if;
  if p_action = 'add' then
    insert into public.social_keywords(keyword,reply_text,global_enabled)
    values (btrim(p_keyword),p_reply,true)
    on conflict (keyword_key) do nothing;
    if found then return 'added'; else return 'exists'; end if;
  elsif p_action = 'edit' then
    update public.social_keywords
    set reply_text = p_reply, revision = gen_random_uuid()
    where (p_id is null and keyword_key = public.social_keyword_key(p_keyword))
       or (id = p_id and revision = p_revision);
    if found then return 'edited'; end if;
  elsif p_action = 'delete' then
    delete from public.social_keywords
    where (p_id is null and keyword_key = public.social_keyword_key(p_keyword))
       or (id = p_id and revision = p_revision);
    if found then return 'deleted'; end if;
  end if;
  return 'stale';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.social_admin_event(p_actor text, p_chat text, p_update bigint, p_action text, p_value text DEFAULT NULL::text, p_reply text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  response jsonb;
  draft public.social_admin_drafts%rowtype;
  rule public.social_keywords%rowtype;
  action_result text;
  page_start integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('social-admin:' || p_actor || ':' || p_chat, 0));
  select result into response from public.social_admin_updates
  where actor = p_actor and chat = p_chat and update_id = p_update;
  if found then return response; end if;

  select * into draft from public.social_admin_drafts
  where actor = p_actor and chat = p_chat and expires_at > now();

  if p_action in ('menu','cancel') then
    delete from public.social_admin_drafts where actor = p_actor and chat = p_chat;
    response := jsonb_build_object('kind','menu');
  elsif p_action in ('on','off','add','edit','delete') then
    response := jsonb_build_object('kind',public.social_admin_apply(p_action,p_value,p_reply));
    delete from public.social_admin_drafts where actor = p_actor and chat = p_chat;
  elsif p_action in ('list','choose_edit','choose_delete') then
    page_start := case when p_value ~ '^[0-9]{1,5}$' then p_value::integer else 0 end;
    select jsonb_build_object('kind',p_action,'offset',page_start,
      'items',coalesce(jsonb_agg(to_jsonb(r) order by r.keyword_key),'[]'::jsonb)) into response
    from (select id,keyword,keyword_key,left(reply_text,160) as reply_text,global_enabled
      from public.social_keywords order by keyword_key limit 9 offset page_start) r;
  elsif p_action = 'begin_add' then
    insert into public.social_admin_drafts(actor,chat,phase) values (p_actor,p_chat,'keyword')
    on conflict (actor,chat) do update set phase = 'keyword', keyword = null, reply_text = null,
      keyword_id = null, revision = null, nonce = default, expires_at = default;
    response := jsonb_build_object('kind','keyword');
  elsif p_action in ('pick_edit','pick_delete') then
    select * into rule from public.social_keywords where id = p_value::uuid;
    if found then
      insert into public.social_admin_drafts(actor,chat,phase,keyword,keyword_id,revision,reply_text)
      values (p_actor,p_chat,case when p_action = 'pick_edit' then 'edit_reply' else 'confirm_delete' end,
        rule.keyword,rule.id,rule.revision,null)
      on conflict (actor,chat) do update set phase = excluded.phase, keyword = excluded.keyword,
        keyword_id = excluded.keyword_id, revision = excluded.revision, reply_text = null,
        nonce = default, expires_at = default
      returning * into draft;
      response := jsonb_build_object('kind',draft.phase,'keyword',draft.keyword,'nonce',draft.nonce);
    end if;
  elsif p_action = 'text' and draft.phase = 'keyword' then
    if char_length(public.social_keyword_key(p_value)) between 1 and 100 then
      update public.social_admin_drafts set keyword = btrim(p_value),phase = 'add_reply',expires_at = default
      where actor = p_actor and chat = p_chat;
      response := jsonb_build_object('kind','add_reply','keyword',btrim(p_value));
    else response := jsonb_build_object('kind','bad_keyword'); end if;
  elsif p_action = 'text' and draft.phase in ('edit_reply','add_reply') then
    if char_length(btrim(p_value)) between 1 and 500 then
      update public.social_admin_drafts set reply_text = p_value,
        phase = case when draft.phase = 'edit_reply' then 'confirm_edit' else 'confirm_add' end,
        expires_at = default where actor = p_actor and chat = p_chat returning * into draft;
      response := jsonb_build_object('kind',draft.phase,'keyword',draft.keyword,'reply',draft.reply_text,'nonce',draft.nonce);
    else response := jsonb_build_object('kind','bad_reply'); end if;
  elsif p_action = 'confirm' and draft.nonce::text = p_value and
      draft.phase in ('confirm_add','confirm_edit','confirm_delete') then
    action_result := public.social_admin_apply(substr(draft.phase,9),draft.keyword,draft.reply_text,
      draft.keyword_id,draft.revision);
    delete from public.social_admin_drafts where actor = p_actor and chat = p_chat;
    response := jsonb_build_object('kind',action_result);
  elsif p_action = 'text' then
    response := jsonb_build_object('kind',case when draft.phase like 'confirm_%' then 'await_confirm' else 'other' end);
  end if;

  response := coalesce(response,jsonb_build_object('kind','stale'));
  insert into public.social_admin_updates values (p_actor,p_chat,p_update,response);
  return response;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamp with time zone, p_activation timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform 1 from public.social_reply_switch
    where singleton and enabled and activated_at = p_activation
      and p_created > activated_at and p_created <= clock_timestamp()
    for share;
  if not found then return false; end if;
  insert into public.r54_reply_claims(platform,comment_id,post_id,state)
  values (p_platform,p_comment,p_post,'sending')
  on conflict (platform,comment_id) do nothing;
  return found;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.social_rules(p_platform text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'keyword', k.keyword, 'reply_text', k.reply_text,
    'global', k.global_enabled, 'post_ids', coalesce(p.posts, array[]::text[])
  ) order by k.keyword_key), '[]'::jsonb)
  from public.social_keywords k
  left join (
    select keyword_id,array_agg(post_id order by post_id) as posts
    from public.social_keyword_posts where platform = p_platform group by keyword_id
  ) p on p.keyword_id = k.id
  where p_platform in ('facebook','instagram','threads') and (k.global_enabled or p.posts is not null);
$function$
;

alter table public.r54_reply_claims enable row level security; revoke all on public.r54_reply_claims from public,anon,authenticated; grant select,insert,update,delete on public.r54_reply_claims to service_role;

alter table public.r54_reply_controls enable row level security; revoke all on public.r54_reply_controls from public,anon,authenticated; grant select,insert,update,delete on public.r54_reply_controls to service_role;

alter table public.social_admin_drafts enable row level security; revoke all on public.social_admin_drafts from public,anon,authenticated; grant select,insert,update,delete on public.social_admin_drafts to service_role;

alter table public.social_admin_updates enable row level security; revoke all on public.social_admin_updates from public,anon,authenticated; grant select,insert,update,delete on public.social_admin_updates to service_role;

alter table public.social_comment_notifications enable row level security; revoke all on public.social_comment_notifications from public,anon,authenticated; grant select,insert,update,delete on public.social_comment_notifications to service_role;

alter table public.social_keyword_posts enable row level security; revoke all on public.social_keyword_posts from public,anon,authenticated; grant select,insert,update,delete on public.social_keyword_posts to service_role;

alter table public.social_keywords enable row level security; revoke all on public.social_keywords from public,anon,authenticated; grant select,insert,update,delete on public.social_keywords to service_role;

alter table public.social_notification_switch enable row level security; revoke all on public.social_notification_switch from public,anon,authenticated; grant select,insert,update,delete on public.social_notification_switch to service_role;

alter table public.social_reply_switch enable row level security; revoke all on public.social_reply_switch from public,anon,authenticated; grant select,insert,update,delete on public.social_reply_switch to service_role;

revoke all on function public.social_admin_apply(p_action text, p_keyword text, p_reply text, p_id uuid, p_revision uuid) from public,anon,authenticated; grant execute on function public.social_admin_apply(p_action text, p_keyword text, p_reply text, p_id uuid, p_revision uuid) to service_role;

revoke all on function public.social_admin_event(p_actor text, p_chat text, p_update bigint, p_action text, p_value text, p_reply text) from public,anon,authenticated; grant execute on function public.social_admin_event(p_actor text, p_chat text, p_update bigint, p_action text, p_value text, p_reply text) to service_role;

revoke all on function public.social_keyword_key(value text) from public,anon,authenticated; grant execute on function public.social_keyword_key(value text) to service_role;

revoke all on function public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamp with time zone, p_activation timestamp with time zone) from public,anon,authenticated; grant execute on function public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamp with time zone, p_activation timestamp with time zone) to service_role;

revoke all on function public.social_rules(p_platform text) from public,anon,authenticated; grant execute on function public.social_rules(p_platform text) to service_role;

insert into public.social_reply_switch(singleton,enabled) values(true,false);

insert into public.social_notification_switch(singleton,enabled,activated_at) values(true,false,now());

insert into public.r54_reply_controls(platform,send_enabled) values ('facebook',false),('instagram',false),('threads',false);

insert into customer_install.schema_versions(version,migration) values (1,'customer-v1-init');

commit;
