/**
 * Format the remaining time on an active subscription for the account/pricing UI.
 * Invalid or absent expiry values intentionally produce an empty label.
 */
export function remainingPlanLabel(
  expiresAt: unknown,
  billingCycle: unknown,
  autoRenew?: boolean,
  now = new Date(),
): string {
  const end = typeof expiresAt === "string" ? new Date(expiresAt) : null;
  if (!end || !Number.isFinite(end.getTime()) || !Number.isFinite(now.getTime())) return "";
  if (end <= now) return "Plan expired";
  if (billingCycle !== "yearly") {
    const days = Math.max(
      1,
      Math.ceil((end.getTime() - now.getTime()) / 86_400_000),
    );
    return `${days} ${days === 1 ? "day" : "days"} remaining till ${autoRenew ? "renewal" : "expiry"}.`;
  }
  let months = Math.max(
    0,
    (end.getFullYear() - now.getFullYear()) * 12 +
      end.getMonth() -
      now.getMonth(),
  );
  const monthAnchor = new Date(now);
  monthAnchor.setMonth(monthAnchor.getMonth() + months);
  if (monthAnchor > end) months -= 1;
  const remainderAnchor = new Date(now);
  remainderAnchor.setMonth(remainderAnchor.getMonth() + months);
  const days = Math.max(
    0,
    Math.ceil((end.getTime() - remainderAnchor.getTime()) / 86_400_000),
  );
  const parts = [
    months > 0 ? `${months} ${months === 1 ? "month" : "months"}` : "",
    days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "",
  ].filter(Boolean);
  return `${parts.join(", ") || "Less than a day"} remaining till ${autoRenew ? "renewal" : "expiry"}.`;
}
