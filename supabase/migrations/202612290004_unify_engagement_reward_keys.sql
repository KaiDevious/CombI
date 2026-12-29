-- Unify likes and reactions into one per-user, per-post token reward.
-- Also normalize historical keys so the same engagement cannot be rewarded twice.

WITH legacy AS (
  SELECT ctid, user_id, created_at,
         substring(event_key from position(':' in event_key) + 1) AS engagement_suffix,
         row_number() OVER (
           PARTITION BY user_id, substring(event_key from position(':' in event_key) + 1)
           ORDER BY created_at, ctid
         ) AS rn
  FROM public.combi_token_ledger
  WHERE event_key LIKE 'like:%' OR event_key LIKE 'reaction:%'
)
DELETE FROM public.combi_token_ledger l
USING legacy x
WHERE l.ctid = x.ctid AND x.rn > 1;

UPDATE public.combi_token_ledger
SET event_key = 'engagement:' || substring(event_key from position(':' in event_key) + 1)
WHERE event_key LIKE 'like:%' OR event_key LIKE 'reaction:%';

CREATE OR REPLACE FUNCTION public.combi_award_activity_tokens()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  uid uuid;
  points integer;
  reward_event_key text;
  today_total integer;
BEGIN
  IF TG_TABLE_NAME = 'posts' THEN
    uid := NEW.author_id;
    points := 5;
    reward_event_key := 'post:' || NEW.id::text;
  ELSIF TG_TABLE_NAME = 'post_comments' THEN
    uid := NEW.author_id;
    points := 2;
    reward_event_key := 'comment:' || NEW.id::text;
  ELSIF TG_TABLE_NAME IN ('post_likes', 'post_reactions') THEN
    uid := NEW.user_id;
    points := 1;
    reward_event_key := 'engagement:' || NEW.post_id::text || ':' || NEW.user_id::text;
  ELSIF TG_TABLE_NAME = 'poll_votes' THEN
    uid := NEW.user_id;
    points := 2;
    reward_event_key := 'pollvote:' || NEW.poll_id::text || ':' || NEW.user_id::text;
  ELSIF TG_TABLE_NAME = 'follows' THEN
    uid := NEW.follower_id;
    points := 2;
    reward_event_key := 'follow:' || NEW.follower_id::text || ':' || NEW.following_id::text;
  ELSE
    RETURN NEW;
  END IF;

  IF uid IS NULL THEN RETURN NEW; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  IF EXISTS (
    SELECT 1 FROM public.combi_token_ledger
    WHERE event_key = reward_event_key
  ) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(amount), 0)::integer INTO today_total
  FROM public.combi_token_ledger
  WHERE user_id = uid
    AND amount > 0
    AND created_at >= date_trunc('day', now());

  IF today_total >= 100 THEN RETURN NEW; END IF;
  points := LEAST(points, 100 - today_total);

  INSERT INTO public.combi_token_ledger(user_id, amount, reason, event_key)
  VALUES (uid, points, TG_TABLE_NAME, reward_event_key)
  ON CONFLICT (event_key) DO NOTHING;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.combi_award_activity_tokens() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['posts','post_comments','post_likes','post_reactions','poll_votes','follows'] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = tbl
        AND t.tgname = CASE tbl
          WHEN 'posts' THEN 'combi_reward_post'
          WHEN 'post_comments' THEN 'combi_reward_comment'
          WHEN 'post_likes' THEN 'combi_reward_like'
          WHEN 'post_reactions' THEN 'combi_reward_reaction'
          WHEN 'poll_votes' THEN 'combi_reward_poll_vote'
          WHEN 'follows' THEN 'combi_reward_follow'
        END
        AND NOT t.tgisinternal
        AND t.tgenabled <> 'D'
    ) THEN
      RAISE EXCEPTION 'Missing or disabled CombI reward trigger for %', tbl;
    END IF;
  END LOOP;
END;
$$;
