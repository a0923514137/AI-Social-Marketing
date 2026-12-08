BEGIN;
INSERT INTO public.r54_reply_controls(platform,send_enabled) VALUES ('facebook',false),('instagram',false),('threads',false) ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS social_keyword_posts_keyword_idx ON public.social_keyword_posts(keyword_id);
CREATE INDEX IF NOT EXISTS reply_outbox_status_next_attempt_at_idx ON threads_patrol.reply_outbox(status,next_attempt_at);
COMMIT;
