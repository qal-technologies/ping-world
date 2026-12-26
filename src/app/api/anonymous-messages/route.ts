import { NextRequest, NextResponse } from "next/server";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { normalizeAnonymousMessagePayload, matchesAnonymousMessageFilter } from "@ping-world/core";
import { getRequestUser } from "@/lib/api-auth";
import {
  activeFlexibleEntitlements,
  computeExpiry,
  PREMIUM_TIERS,
  resolveTier,
} from "@/lib/config/premium";

const MAX_BODY_BYTES = 8 * 1024;


export async function GET(request: NextRequest) {
  const rateLimit = await checkSharedRateLimit(request, "api:anonymous-message-inbox", 60, 60_000);
  if (rateLimit.limited) {
    const retryAfter = Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many inbox requests." },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
    );
  }

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const admin = getSupabaseAdmin();
    const now = new Date().toISOString();
    const { data, error } = await admin
      .from("messages")
      .select("id,content,text,is_seen,is_approved,sender_tag,created_at,expires_at")
      .eq("recipient_id", user.id)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;
    return NextResponse.json(
      { messages: data ?? [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Your inbox is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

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
    const blockedWords = recipientAuth.user.user_metadata?.blocked_words;
    if (matchesAnonymousMessageFilter(content, blockedWords)) {
      // Do not disclose the recipient's private filter terms to the sender.
      return NextResponse.json(
        { success: true },
        { status: 201, headers: { "Cache-Control": "no-store" } },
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

    const maxActiveMessages = PREMIUM_TIERS[expiryTier].maxMessages;
    const deliveryArgs = {
      p_recipient_id: recipientId,
      p_content: content,
      p_sender_tag: senderTag,
      p_expires_at: expiresAt.toISOString(),
      p_max_active_messages: Number.isFinite(maxActiveMessages)
        ? maxActiveMessages
        : null,
    };

    let inserted: { id: string; created_at: string; expires_at: string } | null = null;
    const { data: delivered, error: deliveryError } = await admin.rpc(
      "deliver_anonymous_message",
      deliveryArgs,
    );
    const deliveredRow = Array.isArray(delivered) ? delivered[0] : delivered;

    if (!deliveryError && deliveredRow?.id) {
      inserted = deliveredRow;
    } else if (
      deliveryError?.message?.includes("INBOX_CAPACITY_REACHED")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "This inbox has reached its active message capacity. Please try again later.",
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    } else if (
      deliveryError?.message?.includes("INBOX_NOT_FOUND")
    ) {
      return NextResponse.json(
        { success: false, error: "This inbox is no longer available." },
        { status: 404 },
      );
    } else if (
      deliveryError?.code === "PGRST202" ||
      deliveryError?.code === "42883" ||
      deliveryError?.message?.includes("Could not find the function")
    ) {
      // Backwards-compatible path until the SQL migration is applied.
      if (Number.isFinite(maxActiveMessages)) {
        const now = new Date().toISOString();
        const { count, error: countError } = await admin
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq("recipient_id", recipientId)
          .or(`expires_at.is.null,expires_at.gt.${now}`);
        if (countError) {
          console.error("[anonymous-messages] Inbox capacity check failed:", countError.code);
          return NextResponse.json(
            { success: false, error: "Your message could not be delivered. Please try again." },
            { status: 503 },
          );
        }
        if ((count ?? 0) >= maxActiveMessages) {
          return NextResponse.json(
            {
              success: false,
              error: "This inbox has reached its active message capacity. Please try again later.",
            },
            { status: 409, headers: { "Cache-Control": "no-store" } },
          );
        }
      }

      const { data: fallbackInserted, error: fallbackError } = await admin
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
      if (fallbackError || !fallbackInserted) {
        console.error("[anonymous-messages] Fallback insert failed:", fallbackError?.code || "unknown");
        return NextResponse.json(
          { success: false, error: "Your message could not be delivered. Please try again." },
          { status: 503 },
        );
      }
      inserted = fallbackInserted;
    } else {
      console.error(
        "[anonymous-messages] Message delivery failed:",
        deliveryError?.code || "unknown",
      );
      return NextResponse.json(
        { success: false, error: "Your message could not be delivered. Please try again." },
        { status: 503 },
      );
    }

    if (!inserted) {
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
