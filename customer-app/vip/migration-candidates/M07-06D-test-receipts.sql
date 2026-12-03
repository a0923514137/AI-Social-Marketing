BEGIN;
CREATE TABLE public.arsenal_test_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES public.arsenal_test_orders(id),
 provider_trade_no text NOT NULL UNIQUE,
 provider_period_no text NOT NULL,
 period_number integer NOT NULL CHECK(period_number BETWEEN 1 AND 12),
 amount integer NOT NULL CHECK(amount=60),
 paid_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,period_number)
);
ALTER TABLE public.arsenal_test_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arsenal_test_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.arsenal_test_receipts TO service_role;
-- No member tier changes. No public callback write access.
COMMIT;
