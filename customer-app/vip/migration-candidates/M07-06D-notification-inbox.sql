BEGIN;
CREATE TABLE public.arsenal_test_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES public.arsenal_test_orders(id),
 trade_no text NOT NULL,
 period_no text NOT NULL,
 paid_at timestamptz NOT NULL,
 amount integer NOT NULL CHECK(amount=60),
 received_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,trade_no,period_no,paid_at)
);
ALTER TABLE public.arsenal_test_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arsenal_test_notifications FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.arsenal_test_notifications TO service_role;
COMMIT;