export type DurationStyle = "short" | "long";

export interface FormatDurationOptions {
  /** Compact labels for interfaces or full unit names for prose. */
  style?: DurationStyle;
  /** Maximum number of non-zero units to display. Defaults to two. */
  maxUnits?: 1 | 2 | 3 | 4;
}

/**
 * Format a duration supplied in seconds into human-readable units.
 *
 * Larger units are selected automatically at their natural thresholds:
 * seconds, minutes, hours and days. Calculations remain numeric; this helper
 * only changes presentation and is safe to reuse across web and native apps.
 *
 * @param seconds Duration in seconds.
 * @param options Presentation style and maximum displayed unit count.
 * @returns A concise duration, or an empty string for non-finite input.
 */
export function formatDuration(
  seconds: number,
  options: FormatDurationOptions = {},
): string {
  if (!Number.isFinite(seconds)) return "";

  const { style = "short", maxUnits = 2 } = options;
  const unitLimit = Math.max(1, Math.min(4, Math.trunc(maxUnits)));
  const absolute = Math.abs(seconds);
  const rounded = Math.round(absolute);

  if (rounded === 0) {
    if (absolute === 0) return style === "long" ? "0 seconds" : "0 sec";
    return style === "long" ? "less than a second" : "<1 sec";
  }

  const units = [
    { size: 86_400, short: "day", long: "day" },
    { size: 3_600, short: "hr", long: "hour" },
    { size: 60, short: "min", long: "minute" },
    { size: 1, short: "sec", long: "second" },
  ] as const;

  let remainder = rounded;
  const parts: string[] = [];

  for (const unit of units) {
    const amount = Math.floor(remainder / unit.size);
    if (amount === 0) continue;
    remainder -= amount * unit.size;
    if (style === "long") {
      parts.push(`${amount} ${unit.long}${amount === 1 ? "" : "s"}`);
    } else {
      parts.push(`${amount} ${unit.short}`);
    }
    if (parts.length >= unitLimit) break;
  }

  return `${seconds < 0 ? "−" : ""}${parts.join(" ")}`;
}
