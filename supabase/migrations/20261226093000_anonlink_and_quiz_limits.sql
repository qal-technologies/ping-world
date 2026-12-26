-- AnonLink custom URLs, inbox capacity and atomic quiz quotas.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS custom_link_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_custom_link_id_unique_idx
  ON public.profiles (lower(custom_link_id))
  WHERE custom_link_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_profile_custom_link()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_slug TEXT;
BEGIN
  IF NEW.custom_link_id IS NOT NULL AND btrim(NEW.custom_link_id) <> '' THEN
    v_slug := lower(btrim(NEW.custom_link_id));
    IF v_slug !~ '^[a-z0-9_-]{3,40}$' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'CUSTOM_LINK_ID_INVALID';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id <> NEW.id
        AND (
          lower(p.username) = v_slug
          OR lower(p.custom_link_id) = v_slug
        )
    ) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'CUSTOM_LINK_ID_TAKEN';
    END IF;
    NEW.custom_link_id := v_slug;
  ELSE
    NEW.custom_link_id := NULL;
  END IF;

  IF NEW.username IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id <> NEW.id
      AND lower(p.custom_link_id) = lower(NEW.username)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'USERNAME_RESERVED_BY_CUSTOM_LINK';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_validate_custom_link ON public.profiles;
CREATE TRIGGER profiles_validate_custom_link
  BEFORE INSERT OR UPDATE OF username, custom_link_id
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_profile_custom_link();

-- This RPC locks the recipient profile before counting active messages, so
-- concurrent submissions cannot race past a plan's inbox capacity.
CREATE OR REPLACE FUNCTION public.deliver_anonymous_message(
  p_recipient_id UUID,
  p_content TEXT,
  p_sender_tag TEXT,
  p_expires_at TIMESTAMPTZ,
  p_max_active_messages INTEGER DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  created_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_active_count INTEGER;
  v_id UUID;
  v_created_at TIMESTAMPTZ;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF p_recipient_id IS NULL
    OR p_content IS NULL
    OR length(btrim(p_content)) < 1
    OR length(p_content) > 1000
    OR p_expires_at IS NULL
    OR p_expires_at <= now()
    OR (p_max_active_messages IS NOT NULL AND p_max_active_messages < 1) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_MESSAGE_ARGUMENTS';
  END IF;

  PERFORM 1
    FROM public.profiles p
    WHERE p.id = p_recipient_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INBOX_NOT_FOUND';
  END IF;

  IF p_max_active_messages IS NOT NULL THEN
    SELECT count(*)::INTEGER
      INTO v_active_count
      FROM public.messages m
      WHERE m.recipient_id = p_recipient_id
        AND (m.expires_at IS NULL OR m.expires_at > now());

    IF v_active_count >= p_max_active_messages THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INBOX_CAPACITY_REACHED';
    END IF;
  END IF;

  INSERT INTO public.messages (
    recipient_id, sender_tag, text, content, is_seen, expires_at
  )
  VALUES (
    p_recipient_id, p_sender_tag, p_content, p_content, false, p_expires_at
  )
  RETURNING messages.id, messages.created_at, messages.expires_at
    INTO v_id, v_created_at, v_expires_at;

  RETURN QUERY SELECT v_id, v_created_at, v_expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.deliver_anonymous_message(UUID, TEXT, TEXT, TIMESTAMPTZ, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deliver_anonymous_message(UUID, TEXT, TEXT, TIMESTAMPTZ, INTEGER)
  TO service_role;

-- Enforce the saved-assessment allowance at the database boundary as well as
-- in the builder. The advisory transaction lock serializes inserts per owner.
CREATE OR REPLACE FUNCTION public.enforce_quiz_count_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_metadata JSONB := '{}'::jsonb;
  v_tier TEXT := 'free';
  v_expiry TIMESTAMPTZ;
  v_flexible_quiz BOOLEAN := false;
  v_max_quizzes INTEGER := 5;
  v_count INTEGER;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Supabase upserts fire BEFORE INSERT before resolving the conflict. Do not
  -- count an edit of an already-existing assessment as a new assessment.
  IF EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = NEW.id) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 0));

  SELECT u.raw_app_meta_data
    INTO v_metadata
    FROM auth.users u
    WHERE u.id = NEW.user_id;

  v_tier := lower(COALESCE(v_metadata->>'tier', 'free'));
  IF COALESCE(v_metadata->>'tier_expires_at', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' THEN
    v_expiry := (v_metadata->>'tier_expires_at')::timestamptz;
  END IF;

  IF v_tier = 'pro' AND v_expiry > now() THEN
    v_max_quizzes := 2147483647;
  ELSIF v_tier = 'standard' AND v_expiry > now() THEN
    v_max_quizzes := 20;
  ELSE
    IF jsonb_typeof(v_metadata->'flexible_entitlements') = 'array' THEN
      SELECT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(v_metadata->'flexible_entitlements') AS entitlement
        WHERE lower(COALESCE(entitlement->>'toolId', '')) IN ('quiz', 'quizzable', 'quiz-builder')
          AND CASE
            WHEN COALESCE(entitlement->>'expiresAt', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
              THEN (entitlement->>'expiresAt')::timestamptz > now()
            ELSE false
          END
      ) INTO v_flexible_quiz;
    END IF;

    IF NOT v_flexible_quiz
      AND v_tier = 'flexible'
      AND v_expiry > now()
      AND COALESCE(v_metadata->'purchased_tools', '[]'::jsonb)
        ?| ARRAY['quiz', 'quizzable', 'quiz-builder'] THEN
      v_flexible_quiz := true;
    END IF;

    IF v_flexible_quiz THEN
      v_max_quizzes := 10;
    END IF;
  END IF;

  SELECT count(*)::INTEGER
    INTO v_count
    FROM public.quizzes q
    WHERE q.user_id = NEW.user_id;

  IF v_count >= v_max_quizzes THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'QUIZ_LIMIT_REACHED';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quizzes_enforce_count_limit ON public.quizzes;
CREATE TRIGGER quizzes_enforce_count_limit
  BEFORE INSERT ON public.quizzes
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_quiz_count_limit();

REVOKE ALL ON FUNCTION public.validate_profile_custom_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_quiz_count_limit() FROM PUBLIC, anon, authenticated;
