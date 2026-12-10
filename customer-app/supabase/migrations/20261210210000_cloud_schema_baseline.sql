-- Cloud schema baseline snapshot
-- Project: sandwichdad-subscription-staging (kxwqhuaiplclueehyxdz)
-- Captured: 2026-12-10 (Asia/Taipei) via read-only Management API queries
-- WARNING: This is a baseline snapshot of the existing cloud schema for
-- version control and disaster recovery. Do NOT re-run it against the
-- existing cloud project as a migration; the objects already exist there.
-- Use it to rebuild a fresh project or to diff future changes.
-- Contains schema only: no data rows, no secrets, no token values.

create schema if not exists app_private;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pg_cron;

-- ========== Tables ==========
create table if not exists app_private.app_admins (
  "user_id" uuid not null
);
create table if not exists app_private.payment_log (
  "id" uuid default gen_random_uuid() not null,
  "reference" text not null,
  "actor" uuid not null,
  "user_id" uuid not null,
  "product_code" text not null,
  "amount_twd" integer not null,
  "paid_until" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists app_private.social_comment_ledger (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "comment_id" text not null,
  "post_id" text not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists app_private.social_credentials (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "ciphertext" text not null,
  "key_version" text not null,
  "updated_at" timestamp with time zone default now() not null
);
create table if not exists app_private.social_oauth_states (
  "state_hash" text not null,
  "user_id" uuid not null,
  "platform" text not null,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists app_private.social_reply_ledger (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "comment_id" text not null,
  "post_id" text not null,
  "status" text default 'pending'::text not null,
  "reply_id" text,
  "created_at" timestamp with time zone default now() not null,
  "finished_at" timestamp with time zone
);
create table if not exists app_private.status_log (
  "id" bigint generated always as identity not null,
  "actor" uuid not null,
  "user_id" uuid not null,
  "revoked" boolean not null,
  "reason" text not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists app_private.telegram_bindings (
  "user_id" uuid not null,
  "telegram_user_id" bigint not null,
  "bound_at" timestamp with time zone default now() not null,
  "notifications_enabled" boolean default false not null
);
create table if not exists app_private.telegram_comment_notifications (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "comment_id" text not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists app_private.telegram_link_codes (
  "user_id" uuid not null,
  "code_hash" text not null,
  "expires_at" timestamp with time zone not null
);
create table if not exists app_private.telegram_wizard_state (
  "telegram_user_id" bigint not null,
  "user_id" uuid not null,
  "state" jsonb not null,
  "expires_at" timestamp with time zone not null
);
create table if not exists public.app_keywords (
  "user_id" uuid not null,
  "id" uuid default gen_random_uuid() not null,
  "keyword" text not null,
  "reply" text not null
);
create table if not exists public.app_members (
  "user_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists public.app_patrol_keywords (
  "user_id" uuid not null,
  "platform" text not null,
  "keyword" text not null,
  "enabled" boolean default false not null
);
create table if not exists public.app_post_dates (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "post_id" text not null,
  "published_at" timestamp with time zone not null,
  "expires_at" timestamp with time zone not null
);
create table if not exists public.app_post_rules (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null,
  "post_id" text not null,
  "keyword" text not null,
  "reply" text not null,
  "enabled" boolean default false not null
);
create table if not exists public.app_products (
  "code" text not null
);
create table if not exists public.app_social_accounts (
  "user_id" uuid not null,
  "platform" text not null,
  "account_id" text not null
);
create table if not exists public.app_subscriptions (
  "user_id" uuid not null,
  "product_code" text not null,
  "trial_started_at" timestamp with time zone default now() not null,
  "trial_ends_at" timestamp with time zone default (now() + '720:00:00'::interval) not null,
  "paid_until" timestamp with time zone,
  "revoked" boolean default false not null
);
create table if not exists public.vip_passwords (
  "month" text not null,
  "hash" text not null,
  "enabled" boolean default false not null,
  "version" text not null
);
create table if not exists public.vip_rate_limits (
  "bucket" text not null,
  "window_start" timestamp with time zone not null,
  "hits" integer not null
);
create table if not exists public.vip_resources (
  "id" uuid default gen_random_uuid() not null,
  "title" text not null,
  "content" text not null,
  "published" boolean default false not null,
  "category" text default 'tutorial'::text not null
);
create table if not exists public.vip_sessions (
  "digest" text not null,
  "month" text not null,
  "version" text not null,
  "expires_at" timestamp with time zone not null
);

-- ========== Constraints ==========
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_admins_pkey'
                 and conrelid = 'app_private.app_admins'::regclass) then
    alter table app_private.app_admins add constraint app_admins_pkey PRIMARY KEY (user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_admins_user_id_fkey'
                 and conrelid = 'app_private.app_admins'::regclass) then
    alter table app_private.app_admins add constraint app_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payment_log_amount_twd_check'
                 and conrelid = 'app_private.payment_log'::regclass) then
    alter table app_private.payment_log add constraint payment_log_amount_twd_check CHECK ((amount_twd > 0));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payment_log_pkey'
                 and conrelid = 'app_private.payment_log'::regclass) then
    alter table app_private.payment_log add constraint payment_log_pkey PRIMARY KEY (id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payment_log_reference_key'
                 and conrelid = 'app_private.payment_log'::regclass) then
    alter table app_private.payment_log add constraint payment_log_reference_key UNIQUE (reference);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_comment_ledger_pkey'
                 and conrelid = 'app_private.social_comment_ledger'::regclass) then
    alter table app_private.social_comment_ledger add constraint social_comment_ledger_pkey PRIMARY KEY (user_id, platform, account_id, comment_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_comment_ledger_user_id_platform_account_id_fkey'
                 and conrelid = 'app_private.social_comment_ledger'::regclass) then
    alter table app_private.social_comment_ledger add constraint social_comment_ledger_user_id_platform_account_id_fkey FOREIGN KEY (user_id, platform, account_id) REFERENCES app_social_accounts(user_id, platform, account_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_credentials_ciphertext_check'
                 and conrelid = 'app_private.social_credentials'::regclass) then
    alter table app_private.social_credentials add constraint social_credentials_ciphertext_check CHECK ((length(ciphertext) > 0));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_credentials_key_version_check'
                 and conrelid = 'app_private.social_credentials'::regclass) then
    alter table app_private.social_credentials add constraint social_credentials_key_version_check CHECK ((length(key_version) > 0));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_credentials_pkey'
                 and conrelid = 'app_private.social_credentials'::regclass) then
    alter table app_private.social_credentials add constraint social_credentials_pkey PRIMARY KEY (user_id, platform, account_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_credentials_user_id_platform_account_id_fkey'
                 and conrelid = 'app_private.social_credentials'::regclass) then
    alter table app_private.social_credentials add constraint social_credentials_user_id_platform_account_id_fkey FOREIGN KEY (user_id, platform, account_id) REFERENCES app_social_accounts(user_id, platform, account_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_oauth_states_pkey'
                 and conrelid = 'app_private.social_oauth_states'::regclass) then
    alter table app_private.social_oauth_states add constraint social_oauth_states_pkey PRIMARY KEY (state_hash);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_oauth_states_platform_check'
                 and conrelid = 'app_private.social_oauth_states'::regclass) then
    alter table app_private.social_oauth_states add constraint social_oauth_states_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_oauth_states_state_hash_check'
                 and conrelid = 'app_private.social_oauth_states'::regclass) then
    alter table app_private.social_oauth_states add constraint social_oauth_states_state_hash_check CHECK ((state_hash ~ '^[a-f0-9]{64}$'::text));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_oauth_states_user_id_fkey'
                 and conrelid = 'app_private.social_oauth_states'::regclass) then
    alter table app_private.social_oauth_states add constraint social_oauth_states_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_reply_ledger_check'
                 and conrelid = 'app_private.social_reply_ledger'::regclass) then
    alter table app_private.social_reply_ledger add constraint social_reply_ledger_check CHECK (((status <> 'sent'::text) OR (reply_id IS NOT NULL)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_reply_ledger_pkey'
                 and conrelid = 'app_private.social_reply_ledger'::regclass) then
    alter table app_private.social_reply_ledger add constraint social_reply_ledger_pkey PRIMARY KEY (user_id, platform, account_id, comment_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_reply_ledger_status_check'
                 and conrelid = 'app_private.social_reply_ledger'::regclass) then
    alter table app_private.social_reply_ledger add constraint social_reply_ledger_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text, 'uncertain'::text])));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_reply_ledger_user_id_platform_account_id_fkey'
                 and conrelid = 'app_private.social_reply_ledger'::regclass) then
    alter table app_private.social_reply_ledger add constraint social_reply_ledger_user_id_platform_account_id_fkey FOREIGN KEY (user_id, platform, account_id) REFERENCES app_social_accounts(user_id, platform, account_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'status_log_pkey'
                 and conrelid = 'app_private.status_log'::regclass) then
    alter table app_private.status_log add constraint status_log_pkey PRIMARY KEY (id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_bindings_pkey'
                 and conrelid = 'app_private.telegram_bindings'::regclass) then
    alter table app_private.telegram_bindings add constraint telegram_bindings_pkey PRIMARY KEY (user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_bindings_telegram_user_id_check'
                 and conrelid = 'app_private.telegram_bindings'::regclass) then
    alter table app_private.telegram_bindings add constraint telegram_bindings_telegram_user_id_check CHECK ((telegram_user_id > 0));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_bindings_telegram_user_id_key'
                 and conrelid = 'app_private.telegram_bindings'::regclass) then
    alter table app_private.telegram_bindings add constraint telegram_bindings_telegram_user_id_key UNIQUE (telegram_user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_bindings_user_id_fkey'
                 and conrelid = 'app_private.telegram_bindings'::regclass) then
    alter table app_private.telegram_bindings add constraint telegram_bindings_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_comment_notifications_pkey'
                 and conrelid = 'app_private.telegram_comment_notifications'::regclass) then
    alter table app_private.telegram_comment_notifications add constraint telegram_comment_notifications_pkey PRIMARY KEY (user_id, platform, account_id, comment_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_comment_notifications_user_id_fkey'
                 and conrelid = 'app_private.telegram_comment_notifications'::regclass) then
    alter table app_private.telegram_comment_notifications add constraint telegram_comment_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_link_codes_code_hash_check'
                 and conrelid = 'app_private.telegram_link_codes'::regclass) then
    alter table app_private.telegram_link_codes add constraint telegram_link_codes_code_hash_check CHECK ((code_hash ~ '^[a-f0-9]{64}$'::text));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_link_codes_code_hash_key'
                 and conrelid = 'app_private.telegram_link_codes'::regclass) then
    alter table app_private.telegram_link_codes add constraint telegram_link_codes_code_hash_key UNIQUE (code_hash);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_link_codes_pkey'
                 and conrelid = 'app_private.telegram_link_codes'::regclass) then
    alter table app_private.telegram_link_codes add constraint telegram_link_codes_pkey PRIMARY KEY (user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_link_codes_user_id_fkey'
                 and conrelid = 'app_private.telegram_link_codes'::regclass) then
    alter table app_private.telegram_link_codes add constraint telegram_link_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'telegram_wizard_state_pkey'
                 and conrelid = 'app_private.telegram_wizard_state'::regclass) then
    alter table app_private.telegram_wizard_state add constraint telegram_wizard_state_pkey PRIMARY KEY (telegram_user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_keywords_keyword_check'
                 and conrelid = 'public.app_keywords'::regclass) then
    alter table public.app_keywords add constraint app_keywords_keyword_check CHECK (((length(keyword) >= 1) AND (length(keyword) <= 100)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_keywords_pkey'
                 and conrelid = 'public.app_keywords'::regclass) then
    alter table public.app_keywords add constraint app_keywords_pkey PRIMARY KEY (user_id, id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_keywords_reply_check'
                 and conrelid = 'public.app_keywords'::regclass) then
    alter table public.app_keywords add constraint app_keywords_reply_check CHECK (((length(reply) >= 1) AND (length(reply) <= 2000)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_keywords_user_id_fkey'
                 and conrelid = 'public.app_keywords'::regclass) then
    alter table public.app_keywords add constraint app_keywords_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_members_pkey'
                 and conrelid = 'public.app_members'::regclass) then
    alter table public.app_members add constraint app_members_pkey PRIMARY KEY (user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_members_user_id_fkey'
                 and conrelid = 'public.app_members'::regclass) then
    alter table public.app_members add constraint app_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_patrol_keywords_keyword_check'
                 and conrelid = 'public.app_patrol_keywords'::regclass) then
    alter table public.app_patrol_keywords add constraint app_patrol_keywords_keyword_check CHECK ((((length(TRIM(BOTH FROM keyword)) >= 1) AND (length(TRIM(BOTH FROM keyword)) <= 200)) AND (keyword = TRIM(BOTH FROM keyword))));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_patrol_keywords_pkey'
                 and conrelid = 'public.app_patrol_keywords'::regclass) then
    alter table public.app_patrol_keywords add constraint app_patrol_keywords_pkey PRIMARY KEY (user_id, platform, keyword);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_patrol_keywords_platform_check'
                 and conrelid = 'public.app_patrol_keywords'::regclass) then
    alter table public.app_patrol_keywords add constraint app_patrol_keywords_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_patrol_keywords_user_id_fkey'
                 and conrelid = 'public.app_patrol_keywords'::regclass) then
    alter table public.app_patrol_keywords add constraint app_patrol_keywords_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_dates_check'
                 and conrelid = 'public.app_post_dates'::regclass) then
    alter table public.app_post_dates add constraint app_post_dates_check CHECK ((expires_at = (((published_at AT TIME ZONE 'UTC'::text) + '3 mons'::interval) AT TIME ZONE 'UTC'::text)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_dates_pkey'
                 and conrelid = 'public.app_post_dates'::regclass) then
    alter table public.app_post_dates add constraint app_post_dates_pkey PRIMARY KEY (user_id, platform, account_id, post_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_dates_user_id_platform_account_id_fkey'
                 and conrelid = 'public.app_post_dates'::regclass) then
    alter table public.app_post_dates add constraint app_post_dates_user_id_platform_account_id_fkey FOREIGN KEY (user_id, platform, account_id) REFERENCES app_social_accounts(user_id, platform, account_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_rules_keyword_check'
                 and conrelid = 'public.app_post_rules'::regclass) then
    alter table public.app_post_rules add constraint app_post_rules_keyword_check CHECK (((length(TRIM(BOTH FROM keyword)) >= 1) AND (length(TRIM(BOTH FROM keyword)) <= 100)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_rules_pkey'
                 and conrelid = 'public.app_post_rules'::regclass) then
    alter table public.app_post_rules add constraint app_post_rules_pkey PRIMARY KEY (user_id, platform, account_id, post_id, keyword);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_rules_post_id_check'
                 and conrelid = 'public.app_post_rules'::regclass) then
    alter table public.app_post_rules add constraint app_post_rules_post_id_check CHECK (((length(TRIM(BOTH FROM post_id)) >= 1) AND (length(TRIM(BOTH FROM post_id)) <= 255)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_rules_reply_check'
                 and conrelid = 'public.app_post_rules'::regclass) then
    alter table public.app_post_rules add constraint app_post_rules_reply_check CHECK (((length(TRIM(BOTH FROM reply)) >= 1) AND (length(TRIM(BOTH FROM reply)) <= 2000)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_post_rules_user_id_platform_account_id_fkey'
                 and conrelid = 'public.app_post_rules'::regclass) then
    alter table public.app_post_rules add constraint app_post_rules_user_id_platform_account_id_fkey FOREIGN KEY (user_id, platform, account_id) REFERENCES app_social_accounts(user_id, platform, account_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_products_pkey'
                 and conrelid = 'public.app_products'::regclass) then
    alter table public.app_products add constraint app_products_pkey PRIMARY KEY (code);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_social_accounts_account_id_check'
                 and conrelid = 'public.app_social_accounts'::regclass) then
    alter table public.app_social_accounts add constraint app_social_accounts_account_id_check CHECK (((length(account_id) >= 1) AND (length(account_id) <= 255)));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_social_accounts_pkey'
                 and conrelid = 'public.app_social_accounts'::regclass) then
    alter table public.app_social_accounts add constraint app_social_accounts_pkey PRIMARY KEY (user_id, platform, account_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_social_accounts_platform_account_id_key'
                 and conrelid = 'public.app_social_accounts'::regclass) then
    alter table public.app_social_accounts add constraint app_social_accounts_platform_account_id_key UNIQUE (platform, account_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_social_accounts_platform_check'
                 and conrelid = 'public.app_social_accounts'::regclass) then
    alter table public.app_social_accounts add constraint app_social_accounts_platform_check CHECK ((platform = ANY (ARRAY['facebook'::text, 'instagram'::text, 'threads'::text])));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_social_accounts_user_id_fkey'
                 and conrelid = 'public.app_social_accounts'::regclass) then
    alter table public.app_social_accounts add constraint app_social_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id) ON DELETE CASCADE;
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_subscriptions_pkey'
                 and conrelid = 'public.app_subscriptions'::regclass) then
    alter table public.app_subscriptions add constraint app_subscriptions_pkey PRIMARY KEY (user_id, product_code);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_subscriptions_product_code_fkey'
                 and conrelid = 'public.app_subscriptions'::regclass) then
    alter table public.app_subscriptions add constraint app_subscriptions_product_code_fkey FOREIGN KEY (product_code) REFERENCES app_products(code);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_subscriptions_user_id_fkey'
                 and conrelid = 'public.app_subscriptions'::regclass) then
    alter table public.app_subscriptions add constraint app_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_members(user_id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_passwords_month_check'
                 and conrelid = 'public.vip_passwords'::regclass) then
    alter table public.vip_passwords add constraint vip_passwords_month_check CHECK ((month ~ '^[0-9]{4}-[0-9]{2}$'::text));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_passwords_pkey'
                 and conrelid = 'public.vip_passwords'::regclass) then
    alter table public.vip_passwords add constraint vip_passwords_pkey PRIMARY KEY (month);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_rate_limits_pkey'
                 and conrelid = 'public.vip_rate_limits'::regclass) then
    alter table public.vip_rate_limits add constraint vip_rate_limits_pkey PRIMARY KEY (bucket);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_resources_category_check'
                 and conrelid = 'public.vip_resources'::regclass) then
    alter table public.vip_resources add constraint vip_resources_category_check CHECK ((category = ANY (ARRAY['tool'::text, 'tutorial'::text, 'template'::text])));
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_resources_pkey'
                 and conrelid = 'public.vip_resources'::regclass) then
    alter table public.vip_resources add constraint vip_resources_pkey PRIMARY KEY (id);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vip_sessions_pkey'
                 and conrelid = 'public.vip_sessions'::regclass) then
    alter table public.vip_sessions add constraint vip_sessions_pkey PRIMARY KEY (digest);
  end if;
end $$;

-- ========== Indexes (non-constraint) ==========

-- ========== Row Level Security ==========
alter table app_private.app_admins enable row level security;
alter table app_private.payment_log enable row level security;
alter table app_private.social_comment_ledger enable row level security;
alter table app_private.social_credentials enable row level security;
alter table app_private.social_oauth_states enable row level security;
alter table app_private.social_reply_ledger enable row level security;
alter table app_private.status_log enable row level security;
alter table app_private.telegram_bindings enable row level security;
alter table app_private.telegram_comment_notifications enable row level security;
alter table app_private.telegram_link_codes enable row level security;
alter table app_private.telegram_wizard_state enable row level security;
alter table public.app_keywords enable row level security;
alter table public.app_members enable row level security;
alter table public.app_patrol_keywords enable row level security;
alter table public.app_post_dates enable row level security;
alter table public.app_post_rules enable row level security;
alter table public.app_products enable row level security;
alter table public.app_social_accounts enable row level security;
alter table public.app_subscriptions enable row level security;
alter table public.vip_passwords enable row level security;
alter table public.vip_rate_limits enable row level security;
alter table public.vip_resources enable row level security;
alter table public.vip_sessions enable row level security;
drop policy if exists keyword_delete on public.app_keywords;
create policy keyword_delete on public.app_keywords for delete to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists keyword_insert on public.app_keywords;
create policy keyword_insert on public.app_keywords for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists keyword_read on public.app_keywords;
create policy keyword_read on public.app_keywords for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists keyword_update on public.app_keywords;
create policy keyword_update on public.app_keywords for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists member_self on public.app_members;
create policy member_self on public.app_members for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists patrol_delete on public.app_patrol_keywords;
create policy patrol_delete on public.app_patrol_keywords for delete to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists patrol_insert on public.app_patrol_keywords;
create policy patrol_insert on public.app_patrol_keywords for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists patrol_read on public.app_patrol_keywords;
create policy patrol_read on public.app_patrol_keywords for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists patrol_update on public.app_patrol_keywords;
create policy patrol_update on public.app_patrol_keywords for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists app_post_dates_owner on public.app_post_dates;
create policy app_post_dates_owner on public.app_post_dates for select to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));
drop policy if exists own_rules_delete on public.app_post_rules;
create policy own_rules_delete on public.app_post_rules for delete to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists own_rules_insert on public.app_post_rules;
create policy own_rules_insert on public.app_post_rules for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists own_rules_read on public.app_post_rules;
create policy own_rules_read on public.app_post_rules for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists own_rules_update on public.app_post_rules;
create policy own_rules_update on public.app_post_rules for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND app_active(user_id, 'social_auto'::text)));
drop policy if exists own_accounts on public.app_social_accounts;
create policy own_accounts on public.app_social_accounts for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
drop policy if exists subscription_self on public.app_subscriptions;
create policy subscription_self on public.app_subscriptions for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

-- ========== Functions / RPC ==========
CREATE OR REPLACE FUNCTION app_private.consume_social_oauth_state(p_hash text, p_platform text)
 RETURNS TABLE(user_id uuid, platform text)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
delete from app_private.social_oauth_states s
where s.state_hash=p_hash and s.platform=p_platform and s.expires_at>now()
returning s.user_id,s.platform
$function$;
CREATE OR REPLACE FUNCTION app_private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from app_private.app_admins where user_id=auth.uid()) $function$;
CREATE OR REPLACE FUNCTION app_private.members_page(p_offset integer)
 RETURNS TABLE(user_id uuid, trial_ends_at timestamp with time zone, paid_until timestamp with time zone, revoked boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
if not app_private.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
return query select s.user_id,s.trial_ends_at,s.paid_until,s.revoked from public.app_subscriptions s where s.product_code='social_auto' order by s.user_id limit 100 offset greatest(0,coalesce(p_offset,0)); end $function$;
CREATE OR REPLACE FUNCTION app_private.new_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
if new.is_anonymous is not true then
insert into public.app_members(user_id) values(new.id) on conflict do nothing;
insert into public.app_subscriptions(user_id,product_code) values(new.id,'social_auto') on conflict do nothing;
end if; return new; end $function$;
CREATE OR REPLACE FUNCTION app_private.record_payment(p_user uuid, p_product text, p_reference text, p_amount integer, p_days integer)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare expiry timestamptz;
begin
if not exists(select 1 from app_private.app_admins where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501'; end if;
if p_days is null or p_days not between 1 and 366 or p_amount is null or p_amount<=0 or p_reference is null or length(trim(p_reference)) not between 1 and 200 then raise exception 'invalid payment'; end if;
update public.app_subscriptions set paid_until=greatest(now(),trial_ends_at,paid_until)+make_interval(days=>p_days) where user_id=p_user and product_code=p_product and not revoked returning paid_until into expiry;
if not found then raise exception 'subscription missing or revoked'; end if;
insert into app_private.payment_log(reference,actor,user_id,product_code,amount_twd,paid_until) values(trim(p_reference),auth.uid(),p_user,p_product,p_amount,expiry);
return expiry;
end $function$;
CREATE OR REPLACE FUNCTION app_private.set_status(p_user uuid, p_revoked boolean, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
if not app_private.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
if p_revoked is null or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'invalid status'; end if;
if exists(select 1 from app_private.app_admins where user_id=p_user) then raise exception 'protected admin'; end if;
update public.app_subscriptions set revoked=p_revoked where user_id=p_user and product_code='social_auto';
if not found then raise exception 'member missing'; end if;
insert into app_private.status_log(actor,user_id,revoked,reason) values(auth.uid(),p_user,p_revoked,trim(p_reason)); end $function$;
CREATE OR REPLACE FUNCTION public.app_active(p_user uuid, p_product text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select exists(select 1 from public.app_subscriptions where user_id=p_user and product_code=p_product and not revoked and greatest(trial_ends_at,paid_until)>now()) $function$;
CREATE OR REPLACE FUNCTION public.app_claim_comment_preview(p_user uuid, p_platform text, p_account text, p_post text, p_comment text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin
if not public.app_active(p_user,'social_auto') or not exists(select 1 from public.app_post_rules where user_id=p_user and platform=p_platform and account_id=p_account and post_id=p_post and enabled) then return false; end if;
insert into app_private.social_comment_ledger(user_id,platform,account_id,post_id,comment_id) values(p_user,p_platform,p_account,p_post,p_comment) on conflict do nothing; return found; end $function$;
CREATE OR REPLACE FUNCTION public.app_claim_social_reply(p_user uuid, p_platform text, p_account text, p_post text, p_comment text, p_keyword text, p_reply text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not public.app_active(p_user,'social_auto') then return false; end if;
 if not exists(select 1 from public.app_post_rules r join public.app_post_dates d using(user_id,platform,account_id,post_id)
 where r.user_id=p_user and r.platform=p_platform and r.account_id=p_account and r.post_id=p_post and r.keyword=p_keyword and r.reply=p_reply and r.enabled and d.published_at<=now() and d.expires_at>now()) then return false; end if;
 insert into app_private.social_reply_ledger(user_id,platform,account_id,comment_id,post_id) values(p_user,p_platform,p_account,p_comment,p_post) on conflict do nothing;
 return found;
end; $function$;
CREATE OR REPLACE FUNCTION public.app_cleanup_reply_ledger()
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare removed bigint;
begin
 delete from app_private.social_reply_ledger
 where status in ('sent','failed','uncertain')
 and finished_at is not null
 and ((created_at at time zone 'UTC')+interval '3 months') at time zone 'UTC' < now()
 and ((finished_at at time zone 'UTC')+interval '3 months') at time zone 'UTC' < now();
 get diagnostics removed = row_count;
 return removed;
end; $function$;
CREATE OR REPLACE FUNCTION public.app_consume_oauth_state(p_hash text, p_platform text)
 RETURNS TABLE(user_id uuid, platform text)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select * from app_private.consume_social_oauth_state(p_hash,p_platform) $function$;
CREATE OR REPLACE FUNCTION public.app_finish_social_reply(p_user uuid, p_platform text, p_account text, p_comment text, p_status text, p_reply_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_status not in ('sent','failed','uncertain') or (p_status='sent' and coalesce(p_reply_id,'')='') then raise exception 'invalid_outcome'; end if;
 update app_private.social_reply_ledger set status=p_status,reply_id=case when p_status='sent' then p_reply_id else null end,finished_at=now() where user_id=p_user and platform=p_platform and account_id=p_account and comment_id=p_comment and status='pending';
 return found;
end; $function$;
CREATE OR REPLACE FUNCTION public.app_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select app_private.is_admin() $function$;
CREATE OR REPLACE FUNCTION public.app_members_page(p_offset integer)
 RETURNS TABLE(user_id uuid, trial_ends_at timestamp with time zone, paid_until timestamp with time zone, revoked boolean)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select * from app_private.members_page(p_offset) $function$;
CREATE OR REPLACE FUNCTION public.app_read_social_credential(p_user uuid, p_platform text, p_account text)
 RETURNS TABLE(ciphertext text, key_version text)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select c.ciphertext,c.key_version from app_private.social_credentials c where c.user_id=p_user and c.platform=p_platform and c.account_id=p_account and public.app_active(p_user,'social_auto') $function$;
CREATE OR REPLACE FUNCTION public.app_record_payment(p_user uuid, p_product text, p_reference text, p_amount integer, p_days integer)
 RETURNS timestamp with time zone
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select app_private.record_payment(p_user,p_product,p_reference,p_amount,p_days) $function$;
CREATE OR REPLACE FUNCTION public.app_save_verified_accounts(p_records jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r jsonb; u uuid; p text; a text;
begin
if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records) not between 1 and 100 then raise exception 'invalid records'; end if;
for r in select value from jsonb_array_elements(p_records) loop
u:=(r->>'user_id')::uuid; p:=r->>'platform'; a:=r->>'account_id';
if not public.app_active(u,'social_auto') then raise exception 'inactive member'; end if;
insert into public.app_social_accounts(user_id,platform,account_id) values(u,p,a) on conflict(user_id,platform,account_id) do nothing;
insert into app_private.social_credentials(user_id,platform,account_id,ciphertext,key_version) values(u,p,a,r->>'ciphertext',r->>'key_version')
on conflict(user_id,platform,account_id) do update set ciphertext=excluded.ciphertext,key_version=excluded.key_version,updated_at=now();
end loop;
end $function$;
CREATE OR REPLACE FUNCTION public.app_set_status(p_user uuid, p_revoked boolean, p_reason text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select app_private.set_status(p_user,p_revoked,p_reason) $function$;
CREATE OR REPLACE FUNCTION public.app_store_oauth_state(p_record jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ insert into app_private.social_oauth_states(state_hash,user_id,platform,expires_at) values(p_record->>'state_hash',(p_record->>'user_id')::uuid,p_record->>'platform',(p_record->>'expires_at')::timestamptz) $function$;
CREATE OR REPLACE FUNCTION public.app_store_post_dates(p_user uuid, p_platform text, p_account text, p_posts jsonb)
 RETURNS SETOF text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not public.app_active(p_user,'social_auto') then raise exception 'inactive_member'; end if;
 if not exists(select 1 from public.app_social_accounts a where a.user_id=p_user and a.platform=p_platform and a.account_id=p_account) then raise exception 'account_unavailable'; end if;
 if jsonb_typeof(p_posts) is distinct from 'array' then raise exception 'invalid_posts'; end if;
 if jsonb_array_length(p_posts)>100 then raise exception 'too_many_posts'; end if;
 insert into public.app_post_dates(user_id,platform,account_id,post_id,published_at,expires_at)
 select p_user,p_platform,p_account,x.post_id,x.published_at,((x.published_at at time zone 'UTC')+interval '3 months') at time zone 'UTC'
 from jsonb_to_recordset(p_posts) as x(post_id text,published_at timestamptz)
 where x.post_id ~ '^[0-9]+(_[0-9]+)?$' and x.published_at<=now()
 on conflict do nothing;
 return query select d.post_id from public.app_post_dates d
 join jsonb_to_recordset(p_posts) as x(post_id text,published_at timestamptz)
 on x.post_id=d.post_id and x.published_at=d.published_at
 where d.user_id=p_user and d.platform=p_platform and d.account_id=p_account and d.published_at<=now() and d.expires_at>now();
end; $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_add_enabled(p_actor bigint, p_platform text, p_account text, p_post text, p_keyword text, p_reply text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r jsonb;
begin
r:=public.app_telegram_manage(p_actor,'add',p_platform,p_account,p_post,p_keyword,p_reply);
if r->>'ok' is distinct from 'true' then return r; end if;
r:=public.app_telegram_manage(p_actor,'on',p_platform,p_account,p_post,trim(p_keyword),null);
if r->>'ok' is distinct from 'true' then raise exception 'enable_failed'; end if;
return r;
end $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_bind(p_hash text, p_actor bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid;
begin
 if p_actor is null or p_actor<=0 then return false; end if;
 delete from app_private.telegram_link_codes where code_hash=p_hash and expires_at>now() returning user_id into u;
 if u is null or not public.app_active(u,'social_auto') then return false; end if;
 insert into app_private.telegram_bindings(user_id,telegram_user_id) values(u,p_actor)
 on conflict do nothing;
 return exists(select 1 from app_private.telegram_bindings where user_id=u and telegram_user_id=p_actor);
end $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_claim_notification(p_user uuid, p_platform text, p_account text, p_comment text)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actor bigint; n integer;
begin
 select telegram_user_id into actor from app_private.telegram_bindings where user_id=p_user and notifications_enabled;
 if actor is null or not public.app_active(p_user,'social_auto') or not exists(select 1 from public.app_social_accounts where user_id=p_user and platform=p_platform and account_id=p_account) then return null; end if;
 insert into app_private.telegram_comment_notifications(user_id,platform,account_id,comment_id) values(p_user,p_platform,p_account,p_comment) on conflict do nothing;
 get diagnostics n=row_count;
 if n=0 then return null; end if;
 return actor;
end $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_issue_link(p_user uuid, p_hash text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not public.app_active(p_user,'social_auto') then raise exception 'inactive_member'; end if;
 insert into app_private.telegram_link_codes values(p_user,p_hash,now()+interval '5 minutes')
 on conflict(user_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at;
end $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_manage(p_actor bigint, p_action text, p_platform text DEFAULT NULL::text, p_account text DEFAULT NULL::text, p_post text DEFAULT NULL::text, p_keyword text DEFAULT NULL::text, p_reply text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid; n integer; result jsonb;
begin
 u:=public.app_telegram_owner(p_actor);
 if u is null then raise exception 'inactive_or_unbound'; end if;
 if p_action in ('notify_on','notify_off') then
 update app_private.telegram_bindings set notifications_enabled=(p_action='notify_on') where user_id=u and telegram_user_id=p_actor;
 return jsonb_build_object('ok',true);
 end if;
 if p_action='list' then
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,keyword,reply,enabled from public.app_post_rules where user_id=u order by platform,account_id,post_id,keyword limit 100) r;
 return result;
 end if;
 if p_action='posts' then
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (select platform,account_id,post_id,published_at from public.app_post_dates where user_id=u and published_at<=now() and expires_at>now() order by published_at desc limit 100) r;
 return result;
 end if;
 if p_action is null or p_action not in ('add','edit','delete','on','off') then raise exception 'invalid_action'; end if;
 if p_platform is null or p_account is null or p_post is null or p_keyword is null or char_length(trim(p_keyword)) not between 1 and 100 then raise exception 'invalid_rule'; end if;
 if p_action in ('add','edit') and (p_reply is null or char_length(trim(p_reply)) not between 1 and 500) then raise exception 'invalid_reply'; end if;
 if p_action in ('add','edit','on') and not exists(select 1 from public.app_post_dates where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and published_at<=now() and expires_at>now()) then raise exception 'expired_or_unknown_post'; end if;
 if p_action='add' then
 insert into public.app_post_rules(user_id,platform,account_id,post_id,keyword,reply,enabled) values(u,p_platform,p_account,p_post,trim(p_keyword),trim(p_reply),false) on conflict do nothing;
 elsif p_action='delete' then
 delete from public.app_post_rules where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 else
 update public.app_post_rules set reply=case when p_action='edit' then trim(p_reply) else reply end,enabled=case when p_action='on' then true when p_action='off' then false else enabled end where user_id=u and platform=p_platform and account_id=p_account and post_id=p_post and keyword=p_keyword;
 end if;
 get diagnostics n=row_count;
 return jsonb_build_object('ok',n=1,'affected',n);
end $function$;
CREATE OR REPLACE FUNCTION public.app_telegram_owner(p_actor bigint)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select user_id from app_private.telegram_bindings where telegram_user_id=p_actor and public.app_active(user_id,'social_auto');
$function$;
CREATE OR REPLACE FUNCTION public.app_telegram_wizard_state(p_actor bigint, p_action text, p_state jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid; result jsonb;
begin
u:=public.app_telegram_owner(p_actor);
if u is null then return null; end if;
if p_action='clear' then delete from app_private.telegram_wizard_state where telegram_user_id=p_actor and user_id=u;
elsif p_action='load' then select state into result from app_private.telegram_wizard_state where telegram_user_id=p_actor and user_id=u and expires_at>now(); return result;
elsif p_action='save' then
if jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>150000 or p_state->>'user' is distinct from u::text then raise exception 'invalid_state'; end if;
insert into app_private.telegram_wizard_state values(p_actor,u,p_state,now()+interval '10 minutes') on conflict(telegram_user_id) do update set user_id=excluded.user_id,state=excluded.state,expires_at=excluded.expires_at;
else raise exception 'invalid_action'; end if;
return null;
end $function$;
CREATE OR REPLACE FUNCTION public.app_timestamp_samples(p_user uuid)
 RETURNS TABLE(platform text, account_id text, comment_id text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select distinct on (l.platform) l.platform,l.account_id,l.comment_id
from app_private.social_reply_ledger l
where l.user_id=p_user and l.status='sent' and public.app_active(p_user,'social_auto')
order by l.platform,l.created_at desc;
$function$;
CREATE OR REPLACE FUNCTION public.vip_consume_limit(p_bucket text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ insert into public.vip_rate_limits as r(bucket,window_start,hits) values(p_bucket,now(),1) on conflict(bucket) do update set hits=case when r.window_start <= now()-interval '1 minute' then 1 else least(r.hits+1,1000000) end,window_start=case when r.window_start <= now()-interval '1 minute' then now() else r.window_start end returning hits<=10 $function$;

-- ========== Triggers ==========
drop trigger if exists app_new_member on auth.users;
CREATE TRIGGER app_new_member AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION app_private.new_member();

-- ========== Grants (from cloud ACLs; owner postgres omitted) ==========
grant insert, select on table app_private.social_comment_ledger to service_role;
grant insert, select, update, delete on table app_private.social_credentials to service_role;
grant insert, select, delete on table app_private.social_oauth_states to service_role;
grant insert, select, update on table app_private.social_reply_ledger to service_role;
grant insert, select, update, delete on table app_private.telegram_bindings to service_role;
grant insert, select on table app_private.telegram_comment_notifications to service_role;
grant insert, select, update, delete on table app_private.telegram_link_codes to service_role;
grant insert, select, update, delete on table app_private.telegram_wizard_state to service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_keywords to service_role;
grant insert, select, update, delete on table public.app_keywords to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_members to service_role;
grant select on table public.app_members to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_patrol_keywords to service_role;
grant insert, select, update, delete on table public.app_patrol_keywords to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_post_dates to service_role;
grant select on table public.app_post_dates to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_post_rules to service_role;
grant insert, select, update, delete on table public.app_post_rules to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_products to service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_social_accounts to service_role;
grant select on table public.app_social_accounts to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.app_subscriptions to service_role;
grant select on table public.app_subscriptions to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vip_passwords to service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vip_rate_limits to service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vip_resources to service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.vip_sessions to service_role;
grant execute on function app_private.consume_social_oauth_state(p_hash text, p_platform text) to service_role;
grant execute on function app_private.is_admin() to authenticated;
grant execute on function app_private.members_page(p_offset integer) to authenticated;
grant execute on function app_private.record_payment(p_user uuid, p_product text, p_reference text, p_amount integer, p_days integer) to authenticated;
grant execute on function app_private.set_status(p_user uuid, p_revoked boolean, p_reason text) to authenticated;
grant execute on function public.app_active(p_user uuid, p_product text) to authenticated;
grant execute on function public.app_active(p_user uuid, p_product text) to service_role;
grant execute on function public.app_claim_comment_preview(p_user uuid, p_platform text, p_account text, p_post text, p_comment text) to service_role;
grant execute on function public.app_claim_social_reply(p_user uuid, p_platform text, p_account text, p_post text, p_comment text, p_keyword text, p_reply text) to service_role;
grant execute on function public.app_cleanup_reply_ledger() to service_role;
grant execute on function public.app_consume_oauth_state(p_hash text, p_platform text) to service_role;
grant execute on function public.app_finish_social_reply(p_user uuid, p_platform text, p_account text, p_comment text, p_status text, p_reply_id text) to service_role;
grant execute on function public.app_is_admin() to service_role;
grant execute on function public.app_is_admin() to authenticated;
grant execute on function public.app_members_page(p_offset integer) to service_role;
grant execute on function public.app_members_page(p_offset integer) to authenticated;
grant execute on function public.app_read_social_credential(p_user uuid, p_platform text, p_account text) to service_role;
grant execute on function public.app_record_payment(p_user uuid, p_product text, p_reference text, p_amount integer, p_days integer) to service_role;
grant execute on function public.app_record_payment(p_user uuid, p_product text, p_reference text, p_amount integer, p_days integer) to authenticated;
grant execute on function public.app_save_verified_accounts(p_records jsonb) to service_role;
grant execute on function public.app_set_status(p_user uuid, p_revoked boolean, p_reason text) to service_role;
grant execute on function public.app_set_status(p_user uuid, p_revoked boolean, p_reason text) to authenticated;
grant execute on function public.app_store_oauth_state(p_record jsonb) to service_role;
grant execute on function public.app_store_post_dates(p_user uuid, p_platform text, p_account text, p_posts jsonb) to service_role;
grant execute on function public.app_telegram_add_enabled(p_actor bigint, p_platform text, p_account text, p_post text, p_keyword text, p_reply text) to service_role;
grant execute on function public.app_telegram_bind(p_hash text, p_actor bigint) to service_role;
grant execute on function public.app_telegram_claim_notification(p_user uuid, p_platform text, p_account text, p_comment text) to service_role;
grant execute on function public.app_telegram_issue_link(p_user uuid, p_hash text) to service_role;
grant execute on function public.app_telegram_manage(p_actor bigint, p_action text, p_platform text, p_account text, p_post text, p_keyword text, p_reply text) to service_role;
grant execute on function public.app_telegram_owner(p_actor bigint) to service_role;
grant execute on function public.app_telegram_wizard_state(p_actor bigint, p_action text, p_state jsonb) to service_role;
grant execute on function public.app_timestamp_samples(p_user uuid) to service_role;
grant execute on function public.vip_consume_limit(p_bucket text) to service_role;

-- ========== Cron jobs ==========
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'app10-reply-ledger-cleanup') then
    perform cron.schedule('app10-reply-ledger-cleanup', '0 19 * * *', $cron$select public.app_cleanup_reply_ledger();$cron$);
  end if;
end $$;
