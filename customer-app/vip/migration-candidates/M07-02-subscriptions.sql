-- M07-02 candidate only; no payment activation.
BEGIN;
CREATE TABLE public.arsenal_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 line_user_id text NOT NULL REFERENCES line_membership_staging.members(line_user_id),
 merchant_order_no text NOT NULL UNIQUE CHECK (merchant_order_no ~ '^[A-Za-z0-9_]{1,30}$'),
 provider_period_no text UNIQUE,
 amount integer NOT NULL DEFAULT 60 CHECK(amount=60),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','cancelled','expired','failed')),
 paid_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status <> 'active' OR (paid_until IS NOT NULL AND provider_period_no IS NOT NULL))
);
CREATE UNIQUE INDEX arsenal_one_open_subscription ON public.arsenal_subscriptions(line_user_id) WHERE status IN ('pending','active');
CREATE TABLE public.arsenal_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 subscription_id uuid NOT NULL REFERENCES public.arsenal_subscriptions(id),
 provider_trade_no text NOT NULL UNIQUE,
 period_number integer NOT NULL CHECK(period_number>0),
 amount integer NOT NULL CHECK(amount=60),
 paid_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(subscription_id,period_number)
);
ALTER TABLE public.arsenal_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arsenal_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arsenal_subscriptions,public.arsenal_payments FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.arsenal_subscriptions TO service_role;
GRANT SELECT,INSERT ON public.arsenal_payments TO service_role;
COMMIT;
