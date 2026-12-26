import { NextRequest, NextResponse } from "next/server";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { normalizeAnonymousMessagePayload } from "@ping-world/core";
import {
  activeFlexibleEntitlements,
  computeExpiry,
  resolveTier,
} from "@/lib/config/premium";

const MAX_BODY_BYTES = 8 * 1024;


export async function POST(request: NextRequest) {
  const [minuteLimit, dailyLimit] = await Promise.all([
    checkSharedRateLimit(request, "api:anonymous-message", 8, 60_000),
    checkSharedRateLimit(request, "api:anonymous-message-daily", 50, 24 * 60 * 60_000),
  ]);
  const blockedBy = minuteLimit.limited ? minuteLimit : dailyLimit.limited ? dailyLimit : null;
  if (blockedBy) {
    const retryAfter = Math.max(1, Math.ceil((blockedBy.reset - Date.now()) / 1000));
    return NextResponse.json(
      { success: false, error: "Too many messages. Please try again later.", retryAfter },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { success: false, error: "Message request is too large." },
        { status: 413 },
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new TypeError("Invalid request body.");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid message request." },
        { status: 400 },
      );
    }

    // Honeypot submissions are acknowledged without being persisted.
    if (typeof body.honeypot === "string" && body.honeypot.trim()) {
      return NextResponse.json(
        { success: true },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
    }

    let normalizedPayload: ReturnType<typeof normalizeAnonymousMessagePayload>;
    try {
      normalizedPayload = normalizeAnonymousMessagePayload({
        recipientId: body.recipientId,
        content: body.content,
        senderTag: body.preReply,
      });
    } catch (error) {
      const status = error instanceof RangeError ? 400 : 404;
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Invalid message request.",
        },
        { status },
      );
    }
    const { recipientId, content, senderTag } = normalizedPayload;

    const admin = getSupabaseAdmin();
    const { data: recipient, error: recipientError } = await admin
      .from("profiles")
      .select("id, tier, username")
      .eq("id", recipientId)
      .maybeSingle();

    if (recipientError || !recipient) {
      return NextResponse.json(
        { success: false, error: "This inbox is no longer available." },
        { status: 404 },
      );
    }

    const tier = resolveTier(recipient.tier);
    const { data: recipientAuth, error: authError } =
      await admin.auth.admin.getUserById(recipientId);
    if (authError || !recipientAuth.user) {
      return NextResponse.json(
        { success: false, error: "This inbox is no longer available." },
        { status: 404 },
      );
    }
    const hasFlexibleAnonLink = activeFlexibleEntitlements(
      recipientAuth.user.app_metadata,
    ).some((entry) => entry.toolId === "anonlink");
    const expiryTier = tier === "free" && hasFlexibleAnonLink ? "flexible" : tier;
    const requestedDays = Number(recipientAuth.user.user_metadata?.message_expiry_days);
    const expiresAt = computeExpiry(
      expiryTier,
      Number.isFinite(requestedDays) && requestedDays > 0 ? requestedDays : 1,
    );

    const { data: inserted, error: insertError } = await admin
      .from("messages")
      .insert({
        recipient_id: recipientId,
        text: content,
        content,
        sender_tag: senderTag,
        is_seen: false,
        expires_at: expiresAt.toISOString(),
      })
      .select("id, created_at, expires_at")
      .single();

    if (insertError || !inserted) {
      console.error(
        "[anonymous-messages] Message insert failed:",
        insertError?.code || "unknown",
      );
      return NextResponse.json(
        { success: false, error: "Your message could not be delivered. Please try again." },
        { status: 503 },
      );
    }

    // The sender's network address is used only as an ephemeral rate-limit key.
    // It is not written to the message row or returned to either participant.
    return NextResponse.json(
      {
        success: true,
        messageId: inserted.id,
        createdAt: inserted.created_at,
        expiresAt: inserted.expires_at,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Message delivery is temporarily unavailable." },
      { status: 503 },
    );
  }
}
