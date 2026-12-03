BEGIN;
-- Internal candidate: invoke only after provider notification verification.
CREATE FUNCTION public.arsenal_record_payment(p_order text,p_period text,p_trade text,p_number integer,p_amount integer,p_paid_at timestamptz)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE s public.arsenal_subscriptions%ROWTYPE;
 e public.arsenal_payments%ROWTYPE;
 n integer;
 expiry timestamptz;
BEGIN
 IF p_amount IS DISTINCT FROM 60 OR p_number IS NULL OR p_number NOT BETWEEN 1 AND 12 OR nullif(p_period,'') IS NULL OR nullif(p_trade,'') IS NULL OR p_paid_at IS NULL OR p_paid_at>now()+interval '5 minutes' THEN RAISE EXCEPTION 'INVALID_PAYMENT'; END IF;
 SELECT * INTO STRICT s FROM public.arsenal_subscriptions WHERE merchant_order_no=p_order FOR UPDATE;
 IF s.provider_period_no IS NOT NULL AND s.provider_period_no<>p_period THEN RAISE EXCEPTION 'PERIOD_MISMATCH'; END IF;
 SELECT * INTO e FROM public.arsenal_payments WHERE provider_trade_no=p_trade;
 IF FOUND THEN
 IF e.subscription_id=s.id AND e.period_number=p_number AND e.amount=p_amount AND e.paid_at=p_paid_at THEN RETURN 'duplicate'; END IF;
 RAISE EXCEPTION 'TRADE_CONFLICT';
 END IF;
 IF s.status NOT IN ('pending','active') THEN RAISE EXCEPTION 'SUBSCRIPTION_NOT_OPEN'; END IF;
 SELECT coalesce(max(period_number),0) INTO n FROM public.arsenal_payments WHERE subscription_id=s.id;
 IF p_number<>n+1 THEN RAISE EXCEPTION 'PERIOD_OUT_OF_SEQUENCE'; END IF;
 expiry := (greatest(coalesce(s.paid_until,p_paid_at),p_paid_at) AT TIME ZONE 'Asia/Taipei' + interval '1 month') AT TIME ZONE 'Asia/Taipei';
 IF expiry<=now() THEN RAISE EXCEPTION 'STALE_PAYMENT_REQUIRES_RECONCILIATION'; END IF;
 INSERT INTO public.arsenal_payments(subscription_id,provider_trade_no,period_number,amount,paid_at) VALUES(s.id,p_trade,p_number,p_amount,p_paid_at);
 UPDATE public.arsenal_subscriptions SET provider_period_no=p_period,status='active',paid_until=expiry WHERE id=s.id;
 UPDATE line_membership_staging.members SET tier='VIP',tier_updated_at=now(),tier_updated_by='arsenal_subscription' WHERE line_user_id=s.line_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'MEMBER_NOT_FOUND'; END IF;
 RETURN 'recorded';
END $$;
REVOKE ALL ON FUNCTION public.arsenal_record_payment(text,text,text,integer,integer,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
-- Deliberately no runtime grant until verified payment handler and integration tests.
COMMIT;
