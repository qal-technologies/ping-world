-- Shared atomic API rate limits for serverless deployments.
-- Only service_role may call the RPC; raw IP addresses are never persisted.

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key_hash TEXT PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  request_count INTEGER NOT NULL CHECK (request_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_rate_limits_expires_at_idx
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_key_hash TEXT,
  p_limit INTEGER,
  p_window_ms INTEGER
)
RETURNS TABLE (
  limited BOOLEAN,
  remaining INTEGER,
  reset_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_window INTERVAL;
  v_count INTEGER;
  v_reset TIMESTAMPTZ;
BEGIN
  IF p_key_hash IS NULL OR p_key_hash !~ '^[a-f0-9]{64} OR p_limit > 10000
    OR p_window_ms < 1000 OR p_window_ms > 2678400000 THEN
    RAISE EXCEPTION 'INVALID_RATE_LIMIT_ARGUMENTS';
  END IF;

  v_window := make_interval(secs => p_window_ms / 1000.0);

  INSERT INTO public.api_rate_limits AS current_limit
    (key_hash, request_count, expires_at, updated_at)
  VALUES
    (p_key_hash, 1, v_now + v_window, v_now)
  ON CONFLICT (key_hash) DO UPDATE
    SET request_count = CASE
          WHEN current_limit.expires_at <= v_now THEN 1
          ELSE current_limit.request_count + 1
        END,
        expires_at = CASE
          WHEN current_limit.expires_at <= v_now THEN v_now + v_window
          ELSE current_limit.expires_at
        END,
        updated_at = v_now
  RETURNING request_count, expires_at
    INTO v_count, v_reset;

  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits
      WHERE expires_at < v_now - INTERVAL '1 day';
  END IF;

  RETURN QUERY
    SELECT v_count > p_limit, GREATEST(p_limit - v_count, 0), v_reset;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER)
  TO service_role;

    OR p_limit IS NULL OR p_window_ms IS NULL
    OR p_limit < 1 OR p_limit > 10000
    OR p_window_ms < 1000 OR p_window_ms > 2678400000 THEN
    RAISE EXCEPTION 'INVALID_RATE_LIMIT_ARGUMENTS';
  END IF;

  v_window := make_interval(secs => p_window_ms / 1000.0);

  INSERT INTO public.api_rate_limits AS current_limit
    (key_hash, request_count, expires_at, updated_at)
  VALUES
    (p_key_hash, 1, v_now + v_window, v_now)
  ON CONFLICT (key_hash) DO UPDATE
    SET request_count = CASE
          WHEN current_limit.expires_at <= v_now THEN 1
          ELSE current_limit.request_count + 1
        END,
        expires_at = CASE
          WHEN current_limit.expires_at <= v_now THEN v_now + v_window
          ELSE current_limit.expires_at
        END,
        updated_at = v_now
  RETURNING request_count, expires_at
    INTO v_count, v_reset;

  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits
      WHERE expires_at < v_now - INTERVAL '1 day';
  END IF;

  RETURN QUERY
    SELECT v_count > p_limit, GREATEST(p_limit - v_count, 0), v_reset;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER)
  TO service_role;
