import { NextRequest, NextResponse } from "next/server";
import { getClientIp, isRateLimited } from "@/lib/rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { computeExpiry, resolveTier } from "@/lib/config/premium";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (
    isRateLimited(ip, "api:anonymous-message", 8, 60_000).limited ||
    isRateLimited(ip, "api:anonymous-message-daily", 50, 24 * 60 * 60_000).limited
  ) {
    return NextResponse.json(
      { success: false, error: "Too many messages. Please try again later." },
      { status: 429 },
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

    const recipientId =
      typeof body.recipientId === "string" ? body.recipientId.trim() : "";
    const content =
      typeof body.content === "string"
        ? body.content.replace(/\u0000/g, "").trim()
        : "";
    const preReply =
      typeof body.preReply === "string" ? body.preReply.trim().slice(0, 120) : null;
    const senderCountry =
      typeof body.senderCountry === "string" &&
      /^[A-Za-z]{2,3}$/.test(body.senderCountry)
        ? body.senderCountry.toUpperCase()
        : null;

    if (!UUID_PATTERN.test(recipientId)) {
      return NextResponse.json(
        { success: false, error: "This inbox could not be found." },
        { status: 404 },
      );
    }
    if (content.length < 3 || content.length > 1000) {
      return NextResponse.json(
        { success: false, error: "Messages must contain 3 to 1,000 characters." },
        { status: 400 },
      );
    }

    const admin = getSupabaseAdmin();
    const { data: recipient, error: recipientError } = await admin
      .from("profiles")
      .select("id, tier, message_expiry_days, is_public_inbox")
      .eq("id", recipientId)
      .maybeSingle();

    if (recipientError || !recipient || recipient.is_public_inbox !== true) {
      return NextResponse.json(
        { success: false, error: "This inbox is no longer available." },
        { status: 404 },
      );
    }

    const tier = resolveTier(recipient.tier);
    const requestedDays = Number(recipient.message_expiry_days);
    const expiresAt = computeExpiry(
      tier,
      Number.isFinite(requestedDays) && requestedDays > 0 ? requestedDays : 7,
    );
    const createdAt = new Date().toISOString();

    const { data: inserted, error: insertError } = await admin
      .from("messages")
      .insert({
        recipient_id: recipientId,
        content,
        pre_reply: preReply || null,
        sender_country: senderCountry,
        is_seen: false,
        created_at: createdAt,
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
