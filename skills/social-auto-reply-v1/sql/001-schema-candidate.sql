BEGIN;
CREATE SCHEMA threads_patrol;
SET LOCAL search_path=public,pg_catalog;
CREATE OR REPLACE FUNCTION public.social_keyword_key(value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$ select lower(btrim(normalize(value, NFKC))) $function$
;
CREATE TABLE public.r54_reply_claims (platform text NOT NULL, comment_id text NOT NULL, post_id text NOT NULL, rule_id bigint, state text DEFAULT 'reserved'::text NOT NULL, response_id text, error_code text, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
CREATE TABLE public.r54_reply_controls (platform text NOT NULL, send_enabled boolean DEFAULT false NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
CREATE TABLE public.social_admin_drafts (actor text NOT NULL, chat text NOT NULL, phase text NOT NULL, keyword text, reply_text text, keyword_id uuid, revision uuid, nonce uuid DEFAULT gen_random_uuid() NOT NULL, expires_at timestamp with time zone DEFAULT (now() + '00:15:00'::interval) NOT NULL);
CREATE TABLE public.social_admin_updates (actor text NOT NULL, chat text NOT NULL, update_id bigint NOT NULL, result jsonb NOT NULL);
CREATE TABLE public.social_comment_notifications (platform text NOT NULL, comment_id text NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, state text DEFAULT 'claimed'::text NOT NULL);
CREATE TABLE public.social_keyword_posts (platform text NOT NULL, post_id text NOT NULL, keyword_id uuid NOT NULL);
CREATE TABLE public.social_keywords (id uuid DEFAULT gen_random_uuid() NOT NULL, keyword text NOT NULL, keyword_key text GENERATED ALWAYS AS (social_keyword_key(keyword)) STORED, reply_text text NOT NULL, global_enabled boolean DEFAULT false NOT NULL, revision uuid DEFAULT gen_random_uuid() NOT NULL);
CREATE TABLE public.social_notification_switch (singleton boolean DEFAULT true NOT NULL, enabled boolean DEFAULT true NOT NULL, activated_at timestamp with time zone NOT NULL, last_update bigint DEFAULT '-1'::integer NOT NULL);
CREATE TABLE public.social_reply_switch (singleton boolean DEFAULT true NOT NULL, enabled boolean DEFAULT false NOT NULL, activated_at timestamp with time zone);
CREATE TABLE threads_patrol.reply_outbox (reply_id text NOT NULL, post_id text NOT NULL, username text NOT NULL, body text, reply_created_at timestamp with time zone, status text DEFAULT 'pending'::text NOT NULL, attempts integer DEFAULT 0 NOT NULL, next_attempt_at timestamp with time zone DEFAULT now() NOT NULL, lease_until timestamp with time zone, lease_id uuid, last_error text, notified_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
CREATE TABLE threads_patrol.settings (id boolean DEFAULT true NOT NULL, baseline_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.r54_reply_claims ADD CONSTRAINT r54_reply_claims_pkey PRIMARY KEY (platform, comment_id);
ALTER TABLE public.r54_reply_claims ADD CONSTRAINT r54_reply_claims_state_check CHECK ((state = ANY (ARRAY['reserved'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));
ALTER TABLE public.r54_reply_controls ADD CONSTRAINT r54_reply_controls_pkey PRIMARY KEY (platform);
ALTER TABLE public.r54_reply_controls ADD CONSTRAINT r54_reply_controls_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
ALTER TABLE public.social_admin_drafts ADD CONSTRAINT social_admin_drafts_pkey PRIMARY KEY (actor, chat);
ALTER TABLE public.social_admin_updates ADD CONSTRAINT social_admin_updates_pkey PRIMARY KEY (actor, chat, update_id);
ALTER TABLE public.social_comment_notifications ADD CONSTRAINT social_comment_notifications_pkey PRIMARY KEY (platform, comment_id);
ALTER TABLE public.social_comment_notifications ADD CONSTRAINT social_comment_notifications_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
ALTER TABLE public.social_comment_notifications ADD CONSTRAINT social_comment_notifications_state_check CHECK ((state = ANY (ARRAY['claimed'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));
ALTER TABLE public.social_keyword_posts ADD CONSTRAINT social_keyword_posts_pkey PRIMARY KEY (platform, post_id, keyword_id);
ALTER TABLE public.social_keyword_posts ADD CONSTRAINT social_keyword_posts_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
ALTER TABLE public.social_keyword_posts ADD CONSTRAINT social_keyword_posts_post_id_check CHECK ((post_id <> ''::text));
ALTER TABLE public.social_keywords ADD CONSTRAINT social_keywords_keyword_key_check CHECK ((keyword_key <> ''::text));
ALTER TABLE public.social_keywords ADD CONSTRAINT social_keywords_keyword_key_key UNIQUE (keyword_key);
ALTER TABLE public.social_keywords ADD CONSTRAINT social_keywords_pkey PRIMARY KEY (id);
ALTER TABLE public.social_keywords ADD CONSTRAINT social_keywords_reply_text_check CHECK (((char_length(btrim(reply_text)) >= 1) AND (char_length(btrim(reply_text)) <= 500)));
ALTER TABLE public.social_notification_switch ADD CONSTRAINT social_notification_switch_pkey PRIMARY KEY (singleton);
ALTER TABLE public.social_notification_switch ADD CONSTRAINT social_notification_switch_singleton_check CHECK (singleton);
ALTER TABLE public.social_reply_switch ADD CONSTRAINT social_reply_switch_check CHECK (((NOT enabled) OR (activated_at IS NOT NULL)));
ALTER TABLE public.social_reply_switch ADD CONSTRAINT social_reply_switch_pkey PRIMARY KEY (singleton);
ALTER TABLE public.social_reply_switch ADD CONSTRAINT social_reply_switch_singleton_check CHECK (singleton);
ALTER TABLE threads_patrol.reply_outbox ADD CONSTRAINT reply_outbox_pkey PRIMARY KEY (reply_id);
ALTER TABLE threads_patrol.reply_outbox ADD CONSTRAINT reply_outbox_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'leased'::text, 'sent'::text, 'dead'::text])));
ALTER TABLE threads_patrol.settings ADD CONSTRAINT settings_id_check CHECK (id);
ALTER TABLE threads_patrol.settings ADD CONSTRAINT settings_pkey PRIMARY KEY (id);
ALTER TABLE public.r54_reply_claims ADD CONSTRAINT r54_reply_claims_platform_fkey FOREIGN KEY (platform) REFERENCES r54_reply_controls(platform);




ALTER TABLE public.social_keyword_posts ADD CONSTRAINT social_keyword_posts_keyword_id_fkey FOREIGN KEY (keyword_id) REFERENCES social_keywords(id) ON DELETE CASCADE;





CREATE OR REPLACE FUNCTION threads_patrol.claim_replies(p_limit integer DEFAULT 10)
 RETURNS TABLE(reply_id text, post_id text, username text, body text, lease_id uuid, attempts integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_limit<1 or p_limit>50 then raise exception 'invalid limit'; end if;
 return query
 with candidates as (
 select o.reply_id from threads_patrol.reply_outbox o
 where (o.status='pending' and o.next_attempt_at<=now())
 or (o.status='leased' and o.lease_until<now())
 order by o.next_attempt_at,o.created_at
 for update skip locked limit p_limit
 )
 update threads_patrol.reply_outbox o set
 status='leased',lease_id=gen_random_uuid(),lease_until=now()+interval '3 minutes',
 attempts=o.attempts+1,updated_at=now()
 from candidates c where o.reply_id=c.reply_id
 returning o.reply_id,o.post_id,o.username,o.body,o.lease_id,o.attempts;
end $function$
;
CREATE OR REPLACE FUNCTION threads_patrol.enqueue_reply(p_reply_id text, p_post_id text, p_username text, p_body text DEFAULT NULL::text, p_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if nullif(btrim(p_reply_id),'') is null or nullif(btrim(p_post_id),'') is null or nullif(btrim(p_username),'') is null then raise exception 'invalid reply'; end if;
 insert into threads_patrol.reply_outbox(reply_id,post_id,username,body,reply_created_at)
 values(p_reply_id,p_post_id,p_username,p_body,p_created_at)
 on conflict(reply_id) do nothing;
 return found;
end $function$
;
CREATE OR REPLACE FUNCTION threads_patrol.finish_reply(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update threads_patrol.reply_outbox o set
 status=case when p_success then 'sent' when o.attempts>=5 then 'dead' else 'pending' end,
 notified_at=case when p_success then now() else o.notified_at end,
 next_attempt_at=case when p_success then o.next_attempt_at else now()+make_interval(secs=>least(3600,60*power(2,least(o.attempts,5))::int)) end,
 lease_until=null,lease_id=null,last_error=case when p_success then null else left(coalesce(p_error,'notification failed'),500) end,
 updated_at=now()
 where o.reply_id=p_reply_id and o.lease_id=p_lease_id and o.status='leased' and o.lease_until>now();
 return found;
end $function$
;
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
CREATE OR REPLACE FUNCTION public.threads_patrol_baseline()
 RETURNS timestamp with time zone
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select baseline_at from threads_patrol.settings where id=true $function$
;
CREATE OR REPLACE FUNCTION public.threads_patrol_claim(p_limit integer DEFAULT 10)
 RETURNS TABLE(reply_id text, post_id text, username text, body text, lease_id uuid, attempts integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select * from threads_patrol.claim_replies(p_limit) $function$
;
CREATE OR REPLACE FUNCTION public.threads_patrol_enqueue(p_reply_id text, p_post_id text, p_username text, p_body text DEFAULT NULL::text, p_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select threads_patrol.enqueue_reply(p_reply_id,p_post_id,p_username,p_body,p_created_at) $function$
;
CREATE OR REPLACE FUNCTION public.threads_patrol_finish(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select threads_patrol.finish_reply(p_reply_id,p_lease_id,p_success,p_error) $function$
;
ALTER TABLE public.r54_reply_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.r54_reply_claims FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.r54_reply_claims TO service_role;
ALTER TABLE public.r54_reply_controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.r54_reply_controls FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.r54_reply_controls TO service_role;
ALTER TABLE public.social_admin_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_admin_drafts FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_admin_drafts TO service_role;
ALTER TABLE public.social_admin_updates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_admin_updates FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_admin_updates TO service_role;
ALTER TABLE public.social_comment_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_comment_notifications FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_comment_notifications TO service_role;
ALTER TABLE public.social_keyword_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_keyword_posts FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_keyword_posts TO service_role;
ALTER TABLE public.social_keywords ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_keywords FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_keywords TO service_role;
ALTER TABLE public.social_notification_switch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_notification_switch FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_notification_switch TO service_role;
ALTER TABLE public.social_reply_switch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.social_reply_switch FROM anon,authenticated,PUBLIC;
GRANT ALL ON public.social_reply_switch TO service_role;
ALTER TABLE threads_patrol.reply_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON threads_patrol.reply_outbox FROM anon,authenticated,PUBLIC;
GRANT ALL ON threads_patrol.reply_outbox TO service_role;
ALTER TABLE threads_patrol.settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON threads_patrol.settings FROM anon,authenticated,PUBLIC;
GRANT ALL ON threads_patrol.settings TO service_role;
GRANT USAGE ON SCHEMA threads_patrol TO service_role;
REVOKE EXECUTE ON FUNCTION public.social_admin_apply(p_action text, p_keyword text, p_reply text, p_id uuid, p_revision uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_admin_apply(p_action text, p_keyword text, p_reply text, p_id uuid, p_revision uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.social_admin_event(p_actor text, p_chat text, p_update bigint, p_action text, p_value text, p_reply text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_admin_event(p_actor text, p_chat text, p_update bigint, p_action text, p_value text, p_reply text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.social_keyword_key(value text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_keyword_key(value text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamp with time zone, p_activation timestamp with time zone) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamp with time zone, p_activation timestamp with time zone) TO service_role;
REVOKE EXECUTE ON FUNCTION public.social_rules(p_platform text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_rules(p_platform text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.threads_patrol_baseline() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.threads_patrol_baseline() TO service_role;
REVOKE EXECUTE ON FUNCTION public.threads_patrol_claim(p_limit integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.threads_patrol_claim(p_limit integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.threads_patrol_enqueue(p_reply_id text, p_post_id text, p_username text, p_body text, p_created_at timestamp with time zone) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.threads_patrol_enqueue(p_reply_id text, p_post_id text, p_username text, p_body text, p_created_at timestamp with time zone) TO service_role;
REVOKE EXECUTE ON FUNCTION public.threads_patrol_finish(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.threads_patrol_finish(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text) TO service_role;
REVOKE EXECUTE ON FUNCTION threads_patrol.claim_replies(p_limit integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION threads_patrol.claim_replies(p_limit integer) TO service_role;
REVOKE EXECUTE ON FUNCTION threads_patrol.enqueue_reply(p_reply_id text, p_post_id text, p_username text, p_body text, p_created_at timestamp with time zone) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION threads_patrol.enqueue_reply(p_reply_id text, p_post_id text, p_username text, p_body text, p_created_at timestamp with time zone) TO service_role;
REVOKE EXECUTE ON FUNCTION threads_patrol.finish_reply(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION threads_patrol.finish_reply(p_reply_id text, p_lease_id uuid, p_success boolean, p_error text) TO service_role;
INSERT INTO public.social_reply_switch(singleton,enabled) VALUES(true,false);
INSERT INTO public.social_notification_switch(singleton,enabled,activated_at) VALUES(true,false,now());
INSERT INTO threads_patrol.settings(id) VALUES(true);
COMMIT;
