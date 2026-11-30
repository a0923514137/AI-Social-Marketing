-- Candidate only: conservative 20 attempts per platform per Taiwan calendar day.
CREATE OR REPLACE FUNCTION public.social_reserve_reply(p_platform text, p_comment text, p_post text, p_created timestamptz, p_activation timestamptz)
RETURNS boolean LANGUAGE plpgsql SET search_path TO '' AS $function$
declare day_start timestamptz; day_end timestamptz;
begin
  if p_platform in ('facebook','instagram') then
    perform pg_catalog.pg_advisory_xact_lock(761204, case when p_platform='facebook' then 1 else 2 end);
  end if;
  perform 1 from public.social_reply_switch
    where singleton and enabled and activated_at = p_activation
      and p_created > activated_at and p_created <= clock_timestamp()
    for share;
  if not found then return false; end if;
  if p_platform in ('facebook','instagram') then
    day_start := date_trunc('day',clock_timestamp() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
    day_end := ((day_start at time zone 'Asia/Taipei') + interval '1 day') at time zone 'Asia/Taipei';
    if (select count(*) from public.r54_reply_claims where platform=p_platform and created_at>=day_start and created_at<day_end) >= 20 then
      return false;
    end if;
  end if;
  insert into public.r54_reply_claims(platform,comment_id,post_id,state,created_at)
  values (p_platform,p_comment,p_post,'sending',clock_timestamp())
  on conflict (platform,comment_id) do nothing;
  return found;
end;
$function$;
