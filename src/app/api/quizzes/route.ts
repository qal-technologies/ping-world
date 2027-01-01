import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/api-auth";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function GET(request: NextRequest) {
  const rateLimit = await checkSharedRateLimit(request, "api:quiz-library", 90, 60_000);
  if (rateLimit.limited) {
    const retryAfter = Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many assessment library requests." },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const admin = getSupabaseAdmin();
    const countOnly = request.nextUrl.searchParams.get("count") === "1";
    if (countOnly) {
      const countId = request.nextUrl.searchParams.get("id");
      if (countId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(countId)) {
        return NextResponse.json({ error: "Invalid assessment ID." }, { status: 400 });
      }
      let countQuery = admin
        .from("quizzes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      if (countId) countQuery = countQuery.eq("id", countId);
      const { count, error } = await countQuery;
      if (error) throw error;
      return NextResponse.json(
        { totalCount: count ?? 0 },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const rawOffset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? 500);
    const offset = Number.isSafeInteger(rawOffset) ? Math.max(0, Math.min(100_000, rawOffset)) : 0;
    const limit = Number.isSafeInteger(rawLimit) ? Math.max(1, Math.min(500, rawLimit)) : 500;
    const { data, count, error } = await admin
      .from("quizzes")
      .select("*", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;

    const nextOffset = (data?.length ?? 0) === limit ? offset + limit : null;
    return NextResponse.json(
      { quizzes: data ?? [], totalCount: count ?? 0, nextOffset },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Your assessment library is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
