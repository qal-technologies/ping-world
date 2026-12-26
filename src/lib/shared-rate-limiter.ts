import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { getClientIp, isRateLimited } from "@/lib/rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export interface RateLimitDecision {
  limited: boolean;
  remaining: number;
  reset: number;
  shared: boolean;
}

/**
 * Uses an atomic Supabase RPC in production so limits work across serverless
 * instances. The bounded in-process limiter remains a fallback until the SQL
 * migration is deployed, and the local-development path stays permissive.
 */
export async function checkSharedRateLimit(
  request: NextRequest,
  route: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitDecision> {
  const ip = getClientIp(request);

  if (process.env.NODE_ENV !== "production") {
    return { ...isRateLimited(ip, route, limit, windowMs), shared: false };
  }

  const keyHash = createHash("sha256")
    .update(`${route}:${ip}`)
    .digest("hex");

  try {
    const { data, error } = await getSupabaseAdmin().rpc(
      "consume_api_rate_limit",
      {
        p_key_hash: keyHash,
        p_limit: limit,
        p_window_ms: windowMs,
      },
    );
    const row = Array.isArray(data) ? data[0] : data;
    const reset = Date.parse(row?.reset_at);

    if (
      !error &&
      row &&
      typeof row.limited === "boolean" &&
      Number.isFinite(reset)
    ) {
      return {
        limited: row.limited,
        remaining: Math.max(0, Number(row.remaining) || 0),
        reset,
        shared: true,
      };
    }
  } catch {
    // The migration may not yet be deployed or the database may be unavailable.
  }

  return { ...isRateLimited(ip, route, limit, windowMs), shared: false };
}
