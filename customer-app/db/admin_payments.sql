create table app_private.app_admins(user_id uuid primary key references auth.users(id));
create table app_private.payment_log(id uuid primary key default gen_random_uuid(), reference text not null unique, actor uuid not null, user_id uuid not null, product_code text not null, amount_twd integer not null check(amount_twd>0), paid_until timestamptz not null, created_at timestamptz not null default now());
alter table app_private.app_admins enable row level security;
alter table app_private.payment_log enable row level security;
revoke all on app_private.app_admins,app_private.payment_log from public,anon,authenticated;
grant usage on schema app_private to authenticated;
create function app_private.record_payment(p_user uuid,p_product text,p_reference text,p_amount integer,p_days integer) returns timestamptz language plpgsql security definer set search_path='' as $$
declare expiry timestamptz;
begin
if not exists(select 1 from app_private.app_admins where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501'; end if;
if p_days is null or p_days not between 1 and 366 or p_amount is null or p_amount<=0 or p_reference is null or length(trim(p_reference)) not between 1 and 200 then raise exception 'invalid payment'; end if;
update public.app_subscriptions set paid_until=greatest(now(),trial_ends_at,paid_until)+make_interval(days=>p_days) where user_id=p_user and product_code=p_product and not revoked returning paid_until into expiry;
if not found then raise exception 'subscription missing or revoked'; end if;
insert into app_private.payment_log(reference,actor,user_id,product_code,amount_twd,paid_until) values(trim(p_reference),auth.uid(),p_user,p_product,p_amount,expiry);
return expiry;
end $$;
revoke all on function app_private.record_payment(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function app_private.record_payment(uuid,text,text,integer,integer) to authenticated;
create function public.app_record_payment(p_user uuid,p_product text,p_reference text,p_amount integer,p_days integer) returns timestamptz language sql security invoker set search_path='' as $$ select app_private.record_payment(p_user,p_product,p_reference,p_amount,p_days) $$;
revoke all on function public.app_record_payment(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.app_record_payment(uuid,text,text,integer,integer) to authenticated;
