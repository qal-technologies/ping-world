export type DateInput = Date | string | number;

/** Parse a date without throwing. Invalid inputs return null. */
export function toValidDate(input: DateInput): Date | null {
  const date = input instanceof Date ? new Date(input.getTime()) : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Format dates consistently through Intl; invalid values produce an empty string. */
export function formatDate(
  input: DateInput,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
  locale?: string,
): string {
  const date = toValidDate(input);
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return "";
  }
}

/** Add calendar days in UTC to avoid DST-dependent results across platforms. */
export function addCalendarDays(input: DateInput, days: number): Date | null {
  const date = toValidDate(input);
  if (!date || !Number.isFinite(days)) return null;
  date.setUTCDate(date.getUTCDate() + Math.trunc(days));
  return date;
}

/** Difference between UTC calendar dates, independent of local timezone/DST. */
export function differenceInCalendarDays(from: DateInput, to: DateInput): number | null {
  const start = toValidDate(from);
  const end = toValidDate(to);
  if (!start || !end) return null;
  const utcStart = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const utcEnd = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.round((utcEnd - utcStart) / 86_400_000);
}

export function isSameCalendarDay(a: DateInput, b: DateInput): boolean {
  const left = toValidDate(a);
  const right = toValidDate(b);
  return !!left && !!right &&
    left.getUTCFullYear() === right.getUTCFullYear() &&
    left.getUTCMonth() === right.getUTCMonth() &&
    left.getUTCDate() === right.getUTCDate();
}

export function startOfUtcDay(input: DateInput): Date | null {
  const date = toValidDate(input);
  if (!date) return null;
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

export function toISOStringOrNull(input: DateInput): string | null {
  return toValidDate(input)?.toISOString() ?? null;
}
