BEGIN;
CREATE FUNCTION public.arsenal_record_test_receipt(p_order text,p_trade text,p_period text,p_amount integer,p_paid_at timestamptz)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE o public.arsenal_test_orders%ROWTYPE;
r public.arsenal_test_receipts%ROWTYPE;
BEGIN
 IF p_amount IS DISTINCT FROM 60 OR p_trade IS NULL OR p_trade !~ '^[A-Za-z0-9]{1,20}$' OR p_period IS NULL OR p_period !~ '^[A-Za-z0-9]{1,20}$' OR p_paid_at IS NULL OR p_paid_at>now()+interval '5 minutes' THEN RAISE EXCEPTION 'INVALID_RECEIPT'; END IF;
 SELECT * INTO STRICT o FROM public.arsenal_test_orders WHERE merchant_order_no=p_order FOR UPDATE;
 SELECT * INTO r FROM public.arsenal_test_receipts WHERE provider_trade_no=p_trade;
 IF FOUND THEN
 IF r.order_id=o.id AND r.provider_period_no=p_period AND r.amount=p_amount AND r.period_number=1 AND r.paid_at=p_paid_at THEN RETURN 'duplicate'; END IF;
 RAISE EXCEPTION 'TRADE_CONFLICT';
 END IF;
 IF o.status<>'pending' OR p_paid_at<o.created_at-interval '5 minutes' THEN RAISE EXCEPTION 'ORDER_NOT_ELIGIBLE'; END IF;
 INSERT INTO public.arsenal_test_receipts(order_id,provider_trade_no,provider_period_no,period_number,amount,paid_at) VALUES(o.id,p_trade,p_period,1,p_amount,p_paid_at);
 UPDATE public.arsenal_test_orders SET status='test_completed' WHERE id=o.id;
 RETURN 'recorded';
END $$;
REVOKE ALL ON FUNCTION public.arsenal_record_test_receipt(text,text,text,integer,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
-- Keep execution disabled until independent provider verification is implemented.
COMMIT;