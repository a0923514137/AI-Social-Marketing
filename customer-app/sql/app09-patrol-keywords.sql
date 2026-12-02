create table public.app_patrol_keywords(user_id uuid not null references public.app_members(user_id) on delete cascade,platform text not null check(platform in ('facebook','instagram','threads')),keyword text not null check(length(trim(keyword)) between 1 and 200 and keyword=trim(keyword)),enabled boolean not null default false,primary key(user_id,platform,keyword));
alter table public.app_patrol_keywords enable row level security;
revoke all on public.app_patrol_keywords from public,anon,authenticated;
grant select,insert,update,delete on public.app_patrol_keywords to authenticated,service_role;
create policy patrol_read on public.app_patrol_keywords for select to authenticated using(user_id=(select auth.uid()));
create policy patrol_insert on public.app_patrol_keywords for insert to authenticated with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
create policy patrol_update on public.app_patrol_keywords for update to authenticated using(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto')) with check(user_id=(select auth.uid()) and public.app_active(user_id,'social_auto'));
create policy patrol_delete on public.app_patrol_keywords for delete to authenticated using(user_id=(select auth.uid()));