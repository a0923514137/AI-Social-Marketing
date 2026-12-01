-- Apply after entitlements.sql in disposable staging only.
begin;
create table public.app_social_accounts (
 user_id uuid not null references public.app_members(user_id),
 platform text not null check(platform in ('facebook','instagram','threads')),
 account_id text not null check(length(account_id) between 1 and 255),
 primary key(user_id,platform,account_id), unique(platform,account_id)
);
create table public.app_post_rules (
 user_id uuid not null, platform text not null, account_id text not null,
 post_id text not null check(length(post_id) between 1 and 255),
 keyword text not null check(length(trim(keyword)) between 1 and 100),
 reply text not null check(length(trim(reply)) between 1 and 2000),
 enabled boolean not null default false,
 primary key(user_id,platform,account_id,post_id,keyword),
 foreign key(user_id,platform,account_id) references public.app_social_accounts on delete cascade
);
create table public.app_social_settings (
 user_id uuid primary key references public.app_members(user_id),
 threads_patrol boolean not null default false,
 threads_post_polling boolean not null default false
);
create table public.app_social_credentials (
 user_id uuid not null, platform text not null, account_id text not null,
 ciphertext text not null check(length(ciphertext)>0), key_version text not null,
 primary key(user_id,platform,account_id),
 foreign key(user_id,platform,account_id) references public.app_social_accounts on delete cascade
);
alter table public.app_social_accounts enable row level security;
alter table public.app_post_rules enable row level security;
alter table public.app_social_settings enable row level security;
alter table public.app_social_credentials enable row level security;
revoke all on public.app_social_accounts,public.app_post_rules,public.app_social_settings,public.app_social_credentials from public,anon,authenticated;
grant select on public.app_social_accounts to authenticated;
grant select,insert,update,delete on public.app_post_rules,public.app_social_settings to authenticated;
grant all on public.app_social_accounts,public.app_post_rules,public.app_social_settings,public.app_social_credentials to service_role;
create policy account_read on public.app_social_accounts for select to authenticated using(user_id=(select auth.uid()));
create policy post_read on public.app_post_rules for select to authenticated using(user_id=(select auth.uid()));
create policy post_write on public.app_post_rules for all to authenticated using(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto')) with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
create policy settings_read on public.app_social_settings for select to authenticated using(user_id=(select auth.uid()));
create policy settings_write on public.app_social_settings for all to authenticated using(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto')) with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
-- Account ownership established by trusted OAuth backend only. Credentials never granted to browser.
commit;
