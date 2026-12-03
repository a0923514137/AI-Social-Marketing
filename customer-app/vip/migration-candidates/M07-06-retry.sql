BEGIN;
ALTER TABLE public.arsenal_test_orders ADD COLUMN checkout_issued_at timestamptz, ADD COLUMN reconciliation_reference text, ADD COLUMN reconciled_at timestamptz;
-- Existing pending orders may already have reached the provider. Fail closed.
UPDATE public.arsenal_test_orders SET checkout_issued_at=now() WHERE status='pending';
CREATE FUNCTION public.arsenal_claim_test_checkout(p_digest text,p_order text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 WITH claimed AS (
 UPDATE public.arsenal_test_orders o SET checkout_issued_at=now()
 WHERE o.merchant_order_no=p_order AND o.status='pending' AND o.checkout_issued_at IS NULL
 AND EXISTS(SELECT 1 FROM public.arsenal_line_sessions s WHERE s.digest=p_digest AND s.line_user_id=o.line_user_id AND s.expires_at>now())
 RETURNING o.id)
 SELECT EXISTS(SELECT 1 FROM claimed)
$$;
REVOKE ALL ON FUNCTION public.arsenal_claim_test_checkout(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.arsenal_claim_test_checkout(text,text) TO service_role;
-- Only a trusted operator may close an order after checking provider mandate status.
CREATE FUNCTION public.arsenal_close_failed_test_order(p_order text,p_reference text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 WITH closed AS (
 UPDATE public.arsenal_test_orders SET status='failed',reconciliation_reference=p_reference,reconciled_at=now()
 WHERE merchant_order_no=p_order AND status='pending' AND checkout_issued_at IS NOT NULL
 AND length(trim(p_reference)) BETWEEN 10 AND 500
 RETURNING id)
 SELECT EXISTS(SELECT 1 FROM closed)
$$;
REVOKE ALL ON FUNCTION public.arsenal_close_failed_test_order(text,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;