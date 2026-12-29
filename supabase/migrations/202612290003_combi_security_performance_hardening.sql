-- CombI security and performance hardening (applied to production 2026-12-29).
-- Reward cap serialization + least-privilege trigger function grants.
CREATE OR REPLACE FUNCTION public.combi_award_activity_tokens()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid; points integer; event_key text; today_total integer;
BEGIN
 IF TG_TABLE_NAME='posts' THEN uid:=NEW.author_id; points:=5; event_key:='post:'||NEW.id;
 ELSIF TG_TABLE_NAME='post_comments' THEN uid:=NEW.author_id; points:=2; event_key:='comment:'||NEW.id;
 ELSIF TG_TABLE_NAME='post_likes' THEN uid:=NEW.user_id; points:=1; event_key:='like:'||NEW.post_id||':'||NEW.user_id;
 ELSIF TG_TABLE_NAME='post_reactions' THEN uid:=NEW.user_id; points:=1; event_key:='reaction:'||NEW.post_id||':'||NEW.user_id;
 ELSIF TG_TABLE_NAME='poll_votes' THEN uid:=NEW.user_id; points:=2; event_key:='pollvote:'||NEW.poll_id||':'||NEW.user_id;
 ELSIF TG_TABLE_NAME='follows' THEN uid:=NEW.follower_id; points:=2; event_key:='follow:'||NEW.follower_id||':'||NEW.following_id;
 ELSE RETURN NEW; END IF;
 IF uid IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
 SELECT COALESCE(SUM(amount),0) INTO today_total FROM public.combi_token_ledger
 WHERE user_id=uid AND amount>0 AND created_at>=date_trunc('day',now());
 IF today_total>=100 THEN RETURN NEW; END IF;
 points:=LEAST(points,100-today_total);
 INSERT INTO public.combi_token_ledger(user_id,amount,reason,event_key)
 VALUES(uid,points,TG_TABLE_NAME,event_key) ON CONFLICT(event_key) DO NOTHING;
 RETURN NEW;
END; $function$;
REVOKE ALL ON FUNCTION public.combi_award_activity_tokens() FROM PUBLIC, anon, authenticated;

-- Add covering indexes for every FK lacking an existing leading-column index.
DO $$
DECLARE fk record; cols text; idx text; already_covered boolean;
BEGIN
 FOR fk IN SELECT c.conrelid,c.conname,c.conkey FROM pg_constraint c
  WHERE c.contype='f' AND c.connamespace='public'::regnamespace
 LOOP
  SELECT string_agg(quote_ident(a.attname),',' ORDER BY k.ord) INTO cols
  FROM unnest(fk.conkey) WITH ORDINALITY k(attnum,ord)
  JOIN pg_attribute a ON a.attrelid=fk.conrelid AND a.attnum=k.attnum;
  SELECT EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=fk.conrelid AND i.indisvalid
   AND i.indnkeyatts>=cardinality(fk.conkey)
   AND (SELECT array_agg(x ORDER BY ord) FROM unnest(i.indkey::smallint[]) WITH ORDINALITY u(x,ord)
        WHERE ord<=cardinality(fk.conkey))=fk.conkey) INTO already_covered;
  IF NOT already_covered THEN
   idx:=left(fk.conname,40)||'_fk_idx';
   EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s)',idx,fk.conrelid::regclass,cols);
  END IF;
 END LOOP;
END $$;

-- Optimize stable auth identity lookups in public RLS policies.
DO $$
DECLARE p record; role_sql text; qual_sql text; check_sql text; cmd_sql text;
BEGIN
 FOR p IN SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
  FROM pg_policies WHERE schemaname='public'
   AND (COALESCE(qual,'') ~* 'auth\\.(uid|role|jwt)\\s*\\('
     OR COALESCE(with_check,'') ~* 'auth\\.(uid|role|jwt)\\s*\\(')
 LOOP
  role_sql:=array_to_string(ARRAY(SELECT CASE WHEN r='public' THEN 'PUBLIC' ELSE quote_ident(r) END FROM unnest(p.roles) r),', ');
  qual_sql:=CASE WHEN p.qual IS NULL THEN NULL ELSE regexp_replace(p.qual,'auth\\.(uid|role|jwt)\\s*\\(\\s*\\)','(select auth.'||substring(p.qual from 'auth\\.(uid|role|jwt)')||'())','gi') END;
  check_sql:=CASE WHEN p.with_check IS NULL THEN NULL ELSE regexp_replace(p.with_check,'auth\\.(uid|role|jwt)\\s*\\(\\s*\\)','(select auth.'||substring(p.with_check from 'auth\\.(uid|role|jwt)')||'())','gi') END;
  EXECUTE format('DROP POLICY %I ON %I.%I',p.policyname,p.schemaname,p.tablename);
  cmd_sql:=format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',p.policyname,p.schemaname,p.tablename,p.permissive,p.cmd,role_sql);
  IF qual_sql IS NOT NULL THEN cmd_sql:=cmd_sql||' USING ('||qual_sql||')'; END IF;
  IF check_sql IS NOT NULL THEN cmd_sql:=cmd_sql||' WITH CHECK ('||check_sql||')'; END IF;
  EXECUTE cmd_sql;
 END LOOP;
END $$;

-- Explicit deny-all client policies; service_role bypasses RLS as intended.
DROP POLICY IF EXISTS bot_accounts_deny_all ON public.bot_accounts;
CREATE POLICY bot_accounts_deny_all ON public.bot_accounts FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
DROP POLICY IF EXISTS bot_id_reservations_deny_all ON public.bot_id_reservations;
CREATE POLICY bot_id_reservations_deny_all ON public.bot_id_reservations FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);

-- Reduce redundant permissive SELECT policies and fix poll option/poll consistency.
DROP POLICY IF EXISTS collection_posts_self_write ON public.collection_posts;
CREATE POLICY collection_posts_self_insert ON public.collection_posts FOR INSERT TO authenticated
 WITH CHECK(EXISTS(SELECT 1 FROM public.collections c WHERE c.id=collection_posts.collection_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY collection_posts_self_update ON public.collection_posts FOR UPDATE TO authenticated
 USING(EXISTS(SELECT 1 FROM public.collections c WHERE c.id=collection_posts.collection_id AND c.user_id=(SELECT auth.uid())))
 WITH CHECK(EXISTS(SELECT 1 FROM public.collections c WHERE c.id=collection_posts.collection_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY collection_posts_self_delete ON public.collection_posts FOR DELETE TO authenticated
 USING(EXISTS(SELECT 1 FROM public.collections c WHERE c.id=collection_posts.collection_id AND c.user_id=(SELECT auth.uid())));

DROP POLICY IF EXISTS collections_self_write ON public.collections;
CREATE POLICY collections_self_insert ON public.collections FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY collections_self_update ON public.collections FOR UPDATE TO authenticated USING(user_id=(SELECT auth.uid())) WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY collections_self_delete ON public.collections FOR DELETE TO authenticated USING(user_id=(SELECT auth.uid()));

DROP POLICY IF EXISTS poll_votes_self_write ON public.poll_votes;
CREATE POLICY poll_votes_self_insert ON public.poll_votes FOR INSERT TO authenticated
 WITH CHECK(user_id=(SELECT auth.uid()) AND EXISTS(SELECT 1 FROM public.poll_options o WHERE o.id=poll_votes.option_id AND o.poll_id=poll_votes.poll_id));
CREATE POLICY poll_votes_self_update ON public.poll_votes FOR UPDATE TO authenticated
 USING(user_id=(SELECT auth.uid()))
 WITH CHECK(user_id=(SELECT auth.uid()) AND EXISTS(SELECT 1 FROM public.poll_options o WHERE o.id=poll_votes.option_id AND o.poll_id=poll_votes.poll_id));
CREATE POLICY poll_votes_self_delete ON public.poll_votes FOR DELETE TO authenticated USING(user_id=(SELECT auth.uid()));

DROP POLICY IF EXISTS post_reactions_self_write ON public.post_reactions;
CREATE POLICY post_reactions_self_insert ON public.post_reactions FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY post_reactions_self_update ON public.post_reactions FOR UPDATE TO authenticated USING(user_id=(SELECT auth.uid())) WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY post_reactions_self_delete ON public.post_reactions FOR DELETE TO authenticated USING(user_id=(SELECT auth.uid()));

-- Same anonymous-session guard, now using a one-time init-plan JWT lookup.
DROP POLICY IF EXISTS deny_anonymous_auth_access ON realtime.messages;
CREATE POLICY deny_anonymous_auth_access ON realtime.messages AS PERMISSIVE FOR ALL TO authenticated
 USING(((SELECT auth.jwt())->>'is_anonymous') IS DISTINCT FROM 'true')
 WITH CHECK(((SELECT auth.jwt())->>'is_anonymous') IS DISTINCT FROM 'true');

-- Remove the confirmed exact duplicate unique index.
DROP INDEX IF EXISTS public.content_labels_target_label_key;
