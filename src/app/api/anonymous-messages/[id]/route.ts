import { NextRequest, NextResponse } from "next/server";
import { checkSharedRateLimit } from "@/lib/shared-rate-limiter";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getRequestUser, readJsonObjectWithinLimit } from "@/lib/api-auth";
import { activeFlexibleEntitlements, resolveTier } from "@/lib/config/premium";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const rateLimit = await checkSharedRateLimit(request, "api:anonymous-message-update", 60, 60_000);
  if (rateLimit.limited) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: "Invalid message." }, { status: 400 });
    }
    const body = await readJsonObjectWithinLimit(request, 2048);
    const admin = getSupabaseAdmin();
    let updates: Record<string, boolean>;

    if (body.action === "seen") {
      updates = { is_seen: true };
    } else if (body.action === "approval" && typeof body.approved === "boolean") {
      const [{ data: profile, error: profileError }, { data: auth, error: authError }] = await Promise.all([
        admin.from("profiles").select("tier").eq("id", user.id).maybeSingle(),
        admin.auth.admin.getUserById(user.id),
      ]);
      if (profileError || authError || !auth.user) {
        return NextResponse.json({ error: "Could not verify your AnonLink plan." }, { status: 503 });
      }
      const tier = resolveTier(profile?.tier);
      const hasFlexibleAnonLink = activeFlexibleEntitlements(auth.user.app_metadata)
        .some((entry) => entry.toolId === "anonlink");
      if (tier === "free" && !hasFlexibleAnonLink) {
        return NextResponse.json({ error: "Public board moderation requires an unlocked AnonLink plan." }, { status: 403 });
      }
      updates = { is_approved: body.approved };
    } else {
      return NextResponse.json({ error: "Invalid message action." }, { status: 400 });
    }

    const { data, error } = await admin
      .from("messages")
      .update(updates)
      .eq("id", id)
      .eq("recipient_id", user.id)
      .select("id,is_seen,is_approved")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This message is no longer available." }, { status: 404 });
    return NextResponse.json({ message: data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return NextResponse.json({ error: "Invalid message action." }, { status: 413 });
    }
    if (error instanceof Error && error.message === "INVALID_BODY") {
      return NextResponse.json({ error: "Message action must be a JSON object." }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not update this message." }, { status: 503 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const rateLimit = await checkSharedRateLimit(request, "api:anonymous-message-delete", 30, 60_000);
  if (rateLimit.limited) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: "Invalid message." }, { status: 400 });
    }
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("messages")
      .delete()
      .eq("id", id)
      .eq("recipient_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This message is no longer available." }, { status: 404 });
    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not delete this message." }, { status: 503 });
  }
}
