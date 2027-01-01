import { NextRequest, NextResponse } from "next/server";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  activeFlexibleEntitlements,
  resolveTier,
} from "@/lib/config/premium";
import { readQuizTierEntitlements } from "@/lib/quiz/quiz-privacy";
import { PRO_APPEARANCE } from "@ping-world/config";

export async function GET(request: NextRequest) {
  const rateLimit = await checkSharedRateLimit(request, "api:public-inbox-read", 60, 60_000);
  if (rateLimit.limited) {
    const retryAfter = Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 1000));
    return NextResponse.json(
      { isPublic: false, messages: [], error: "Please slow down and try again.", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const username = request.nextUrl.searchParams.get("username")?.trim().toLowerCase();
  if (!username || username.length > 40 || !/^[a-z0-9_.-]+$/.test(username)) {
    return NextResponse.json(
      { isPublic: false, messages: [], error: "This public board could not be found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const admin = getSupabaseAdmin();
    const { data: usernameProfile, error: usernameError } = await admin
      .from("profiles")
      .select("id, tier")
      .eq("username", username)
      .maybeSingle();
    if (usernameError) {
      return NextResponse.json(
        { isPublic: false, messages: [], error: "This public board could not be found." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    const { data: customLinkProfile, error: customLinkError } = usernameProfile
      ? { data: null, error: null }
      : await admin
          .from("profiles")
          .select("id, tier")
          .eq("custom_link_id", username)
          .maybeSingle();
    const profile = usernameProfile || customLinkProfile;
    const profileError = customLinkError;

    if (profileError || !profile) {
      return NextResponse.json(
        { isPublic: false, messages: [], error: "This public board could not be found." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { data: authResult, error: authError } =
      await admin.auth.admin.getUserById(profile.id);
    if (authError || !authResult.user) {
      return NextResponse.json(
        { isPublic: false, messages: [] },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const tier = resolveTier(authResult.user.app_metadata?.tier ?? profile.tier);
    const flexibleAnonLink = activeFlexibleEntitlements(
      authResult.user.app_metadata,
    ).some((entry) => entry.toolId === "anonlink");
    const hasPaidAccess = tier !== "free" || flexibleAnonLink;
    const isPublic = authResult.user.user_metadata?.is_public_inbox === true;

    if (!hasPaidAccess || !isPublic) {
      return NextResponse.json(
        { isPublic: false, messages: [] },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const ownerEntitlements = await readQuizTierEntitlements(admin, profile.id);
    const publicAppearance =
      ownerEntitlements.pro &&
      typeof authResult.user.user_metadata?.public_inbox_appearance === "string" &&
      PRO_APPEARANCE.styles.some(
        (style) => style.id === authResult.user.user_metadata.public_inbox_appearance,
      )
        ? authResult.user.user_metadata.public_inbox_appearance
        : null;

    const now = new Date().toISOString();
    const { data: rows, error: messagesError } = await admin
      .from("messages")
      .select("id, content, sender_tag, created_at, expires_at")
      .eq("recipient_id", profile.id)
      .eq("is_approved", true)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("created_at", { ascending: false })
      .limit(100);

    if (messagesError) {
      console.error("[public-inbox] Message query failed:", messagesError.code);
      return NextResponse.json(
        { isPublic: true, messages: [], error: "Messages are temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const messages = (rows ?? []).map((row) => ({
      id: row.id,
      content: row.content,
      pre_reply: row.sender_tag || null,
      created_at: row.created_at,
      expires_at: row.expires_at,
    }));

    return NextResponse.json(
      { isPublic: true, messages, publicAppearance },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { isPublic: false, messages: [], error: "Public messages are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
