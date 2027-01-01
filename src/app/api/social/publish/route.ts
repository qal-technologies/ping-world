import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, readJsonWithinLimit } from "@/lib/api-auth";
import { getClientIp, isRateLimited } from "@/lib/rate-limiter";

interface PublishPayload {
  content: string;
  platforms: string[];
  mediaUrls?: string[];
  canvasBlobBase64?: string;
  hashtags?: string[];
}

interface PlatformResult {
  platform: string;
  success: false;
  status: "rejected" | "not_connected";
  error: string;
}

function validatePost(platform: string, content: string, hasMedia: boolean): string | null {
  const trimmed = content.trim();
  if (/<script\b|javascript:|data:text\/html|onload\s*=|onerror\s*=/i.test(content)) {
    return "Content contains unsupported markup.";
  }
  switch (platform) {
    case "x":
    case "twitter":
      if (!trimmed && !hasMedia) return "X posts require text or media.";
      if (trimmed.length > 280) return "X posts cannot exceed 280 characters.";
      break;
    case "instagram":
      if (!hasMedia) return "Instagram requires an image or video.";
      if (trimmed.length > 2200) return "Instagram captions cannot exceed 2,200 characters.";
      break;
    case "facebook":
      if (!trimmed && !hasMedia) return "Facebook posts require text or media.";
      if (trimmed.length > 63_206) return "Facebook posts exceed the supported character limit.";
      break;
    case "linkedin":
      if (!trimmed && !hasMedia) return "LinkedIn posts require text or media.";
      if (trimmed.length > 3000) return "LinkedIn posts cannot exceed 3,000 characters.";
      break;
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    if (isRateLimited(ip, "api:social-publish", 5, 60_000).limited) {
      return NextResponse.json({ success: false, error: "Too many requests." }, { status: 429 });
    }

    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ success: false, error: "Sign in to continue." }, { status: 401 });
    }
    if (isRateLimited(user.id, "api:social-publish-user", 5, 60_000).limited) {
      return NextResponse.json({ success: false, error: "Publishing limit reached. Try again later." }, { status: 429 });
    }

    const body = await readJsonWithinLimit(request, 2 * 1024 * 1024) as Partial<PublishPayload>;
    const content = typeof body.content === "string" ? body.content : "";
    const platforms = body.platforms;
    const mediaUrls = body.mediaUrls ?? [];
    const hashtags = body.hashtags ?? [];
    const canvasBlobBase64 = body.canvasBlobBase64;

    const allowedPlatforms = new Set(["x", "twitter", "facebook", "instagram", "linkedin"]);
    if (
      content.length > 63_206 ||
      !Array.isArray(platforms) ||
      platforms.length === 0 ||
      platforms.length > 4 ||
      platforms.some((platform) => typeof platform !== "string" || !allowedPlatforms.has(platform)) ||
      new Set(platforms).size !== platforms.length ||
      !Array.isArray(mediaUrls) ||
      !Array.isArray(hashtags) ||
      hashtags.length > 30 ||
      hashtags.some((tag) => typeof tag !== "string" || tag.length > 100) ||
      (canvasBlobBase64 !== undefined && (typeof canvasBlobBase64 !== "string" || canvasBlobBase64.length > 1_500_000))
    ) {
      return NextResponse.json({ success: false, error: "Invalid publishing request." }, { status: 400 });
    }

    if (
      mediaUrls.length > 10 ||
      mediaUrls.some((value) => {
        if (typeof value !== "string" || value.length > 4096) return true;
        try { return new URL(value).protocol !== "https:"; } catch { return true; }
      })
    ) {
      return NextResponse.json({ success: false, error: "Invalid media references." }, { status: 400 });
    }

    const finalContent = [
      content.trim(),
      hashtags.length ? `\n\n${hashtags.map((tag) => tag.startsWith("#") ? tag : `#${tag}`).join(" ")}` : "",
    ].join("");
    const hasMedia = mediaUrls.length > 0 || Boolean(canvasBlobBase64);
    const results: PlatformResult[] = platforms.map((platform) => {
      const rejection = validatePost(platform, finalContent, hasMedia);
      return rejection
        ? { platform, success: false, status: "rejected", error: rejection }
        : {
            platform,
            success: false,
            status: "not_connected",
            error: "Connect your own account before publishing. Shared application-wide social tokens are not supported.",
          };
    });

    // Publishing is deliberately fail-closed until per-user OAuth, scoped token
    // storage, revocation and account ownership checks are implemented.
    return NextResponse.json(
      {
        success: false,
        sandbox: false,
        results,
        summary: "No posts were sent. Per-user social account connections are not available yet.",
      },
      { status: 501 },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not process this publishing request." },
      { status: 400 },
    );
  }
}
