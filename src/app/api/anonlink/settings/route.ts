import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, readJsonObjectWithinLimit } from "@/lib/api-auth";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { activeFlexibleEntitlements, PREMIUM_TIERS, resolveTier } from "@/lib/config/premium";
import { normalizeAnonymousMessageFilter } from "@ping-world/core";
import { readQuizTierEntitlements } from "@/lib/quiz/quiz-privacy";
import { PRO_APPEARANCE } from "@ping-world/config";

export async function PATCH(request: NextRequest) {
  const rateLimit = await checkSharedRateLimit(request, "api:anonlink-settings", 20, 60_000);
  if (rateLimit.limited) return NextResponse.json({ error: "Too many settings updates. Try again shortly." }, { status: 429 });

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const body = await readJsonObjectWithinLimit(request, 4096);
    const admin = getSupabaseAdmin();
    const [{ data: profile, error: profileError }, { data: auth, error: authError }] = await Promise.all([
      admin.from("profiles").select("tier,custom_link_id").eq("id", user.id).maybeSingle(),
      admin.auth.admin.getUserById(user.id),
    ]);
    if (profileError || authError || !profile || !auth.user) {
      return NextResponse.json({ error: "Your AnonLink profile could not be loaded." }, { status: 503 });
    }

    // PATCH fields are optional so future desktop/mobile clients can update
    // one preference without clearing settings they do not yet expose.
    const previousMetadata = auth.user.user_metadata ?? {};
    const rawCustomLink = body.customLinkId === undefined
      ? profile.custom_link_id ?? previousMetadata.custom_link_id
      : body.customLinkId;
    const customLinkId = typeof rawCustomLink === "string"
      ? rawCustomLink.trim().toLowerCase()
      : "";
    const customQuestion = body.customQuestion === undefined
      ? String(previousMetadata.custom_question ?? "").slice(0, 160)
      : typeof body.customQuestion === "string"
        ? body.customQuestion.trim().slice(0, 160)
        : "";
    const isPublicInbox = typeof body.isPublicInbox === "boolean"
      ? body.isPublicInbox
      : previousMetadata.is_public_inbox === true;
    const blockedWords = body.blockedWords === undefined
      ? normalizeAnonymousMessageFilter(previousMetadata.blocked_words)
      : normalizeAnonymousMessageFilter(body.blockedWords);
    const requestedExpiry = body.messageExpiryDays === undefined
      ? Number(previousMetadata.message_expiry_days)
      : Number(body.messageExpiryDays);

    if (customLinkId && !/^[a-z0-9_-]{3,40}$/.test(customLinkId)) {
      return NextResponse.json({ error: "Custom link IDs must be 3–40 lowercase letters, numbers, hyphens or underscores." }, { status: 422 });
    }

    const tier = resolveTier(auth.user.app_metadata?.tier ?? profile.tier);
    const ownerEntitlements = await readQuizTierEntitlements(admin, user.id);
    const requestedPublicBoardAppearance = body.publicBoardAppearance === undefined
      ? previousMetadata.public_inbox_appearance
      : body.publicBoardAppearance;
    const publicBoardAppearance = ownerEntitlements.pro
      && typeof requestedPublicBoardAppearance === "string"
      && PRO_APPEARANCE.styles.some((style) => style.id === requestedPublicBoardAppearance)
        ? requestedPublicBoardAppearance
        : null;
    const hasFlexibleAnonLink = activeFlexibleEntitlements(auth.user.app_metadata)
      .some((entry) => entry.toolId === "anonlink");
    const effectiveTier = tier === "free" && hasFlexibleAnonLink ? "flexible" : tier;
    if (isPublicInbox && !PREMIUM_TIERS[effectiveTier].publicInbox) {
      return NextResponse.json({ error: "A paid AnonLink entitlement is required to publish a message board." }, { status: 403 });
    }
    const maxDays = PREMIUM_TIERS[effectiveTier].maxExpiryDays;
    const safeExpiryDays = Math.max(1, Math.min(
      maxDays,
      Number.isFinite(requestedExpiry) && requestedExpiry > 0 ? Math.round(requestedExpiry) : 1,
    ));

    const nextMetadata = {
      ...previousMetadata,
      custom_question: customQuestion || null,
      message_expiry_days: safeExpiryDays,
      is_public_inbox: isPublicInbox,
      custom_link_id: customLinkId || null,
      blocked_words: blockedWords,
      public_inbox_appearance: publicBoardAppearance,
      is_anonymous: true,
    };
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: nextMetadata,
    });
    if (authUpdateError) throw authUpdateError;

    const { data: updatedProfile, error: profileUpdateError } = await admin
      .from("profiles")
      .update({ custom_link_id: customLinkId || null })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (profileUpdateError || !updatedProfile) {
      await admin.auth.admin.updateUserById(user.id, { user_metadata: previousMetadata });
      const message = profileUpdateError?.message ?? "Profile record not found.";
      if (message.includes("CUSTOM_LINK_ID_TAKEN")) {
        return NextResponse.json({ error: "That custom link ID is already in use. Choose another one." }, { status: 409 });
      }
      if (message.includes("CUSTOM_LINK_ID_INVALID")) {
        return NextResponse.json({ error: "Use 3–40 lowercase letters, numbers, hyphens or underscores." }, { status: 422 });
      }
      return NextResponse.json({ error: "The custom link could not be saved. Apply the AnonLink database update and try again." }, { status: 503 });
    }

    return NextResponse.json(
      { success: true, customLinkId: customLinkId || null, customQuestion, messageExpiryDays: safeExpiryDays, isPublicInbox, blockedWords, publicBoardAppearance },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return NextResponse.json({ error: "Settings request is too large." }, { status: 413 });
    }
    if (error instanceof Error && error.message === "INVALID_BODY") {
      return NextResponse.json({ error: "Settings request must be a JSON object." }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not save your AnonLink settings." }, { status: 503 });
  }
}
