BEGIN;
CREATE TABLE public.arsenal_test_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 line_user_id text NOT NULL REFERENCES line_membership_staging.members(line_user_id),
 merchant_order_no text NOT NULL UNIQUE CHECK(merchant_order_no ~ '^T[a-f0-9]{29}$'),
 amount integer NOT NULL DEFAULT 60 CHECK(amount=60),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cancelled','test_completed','failed')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX arsenal_one_pending_test_order ON public.arsenal_test_orders(line_user_id) WHERE status='pending';
ALTER TABLE public.arsenal_test_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arsenal_test_orders FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.arsenal_test_orders TO service_role;
COMMIT;