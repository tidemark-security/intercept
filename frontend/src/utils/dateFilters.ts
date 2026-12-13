import { formatForBackend, getRelativeTimeLabel, parseISO8601 } from "@tidemark-security/ux";
import type { DateRange } from "@/types/filters";
import { formatAbsoluteTime } from "./dateFormatters";
import type { TimezonePreference } from "./timezonePreference";

export { getUserTimezone, parseRelativeTime, parseISO8601, localToUTC, utcToLocal, formatForDatetimeLocal, normalizeDatetimeLocalValue, formatForBackend, formatForDisplay, isValidDateRange, getRelativeTimeLabel } from "@tidemark-security/ux";

const RELATIVE_OFFSET = /^-([0-9]+)(m|min|h|hr|d)$/;
const minutesPerUnit: Record<string, number> = { m: 1, min: 1, h: 60, hr: 60, d: 1440 };
const earliestSupportedDate = Date.parse("0001-01-01T00:00:00Z");

export function parseDateFilterBound(input: string) {
  const expression = input.trim().toLowerCase();
  if (expression === "now") {
    return { value: expression, relative: true, order: 0 };
  }
  const match = RELATIVE_OFFSET.exec(expression);
  if (match) {
    // Match the API's elapsed UTC time, including across daylight saving changes.
    const offset = Number(match[1]) * minutesPerUnit[match[2]] * 60_000;
    if (expression.length > 64 || Date.now() - offset < earliestSupportedDate) return null;
    return { value: expression, relative: true, order: -offset };
  }
  const date = parseISO8601(input);
  return date ? { value: formatForBackend(date), relative: false, order: date.getTime() } : null;
}

export function rollingDateRange(preset: string): DateRange | null {
  const bound = parseDateFilterBound(preset);
  return bound?.relative ? { start: bound.value, end: "now", preset: bound.value } : null;
}

function getRollingBoundLabel(value: string): string | null {
  if (value.trim().toLowerCase() === "now") return "Now";
  if (!RELATIVE_OFFSET.test(value.trim().toLowerCase())) return null;
  return getRelativeTimeLabel(value).replace(/^Last /, "") + " ago";
}

export function getDateRangeLabel(range: DateRange, timezone: TimezonePreference): string {
  if (range.preset && range.preset !== "custom") {
    return range.preset === "now" ? "Now" : getRelativeTimeLabel(range.preset);
  }

  const start = parseISO8601(range.start);
  const end = parseISO8601(range.end);
  const from = getRollingBoundLabel(range.start) ?? formatAbsoluteTime(start, "MMM d, yyyy", timezone);
  const to = getRollingBoundLabel(range.end) ?? formatAbsoluteTime(end, "MMM d, yyyy", timezone);

  if (from && to) {
    if (start && end && from === to) {
      return from + ", " + formatAbsoluteTime(start, "h:mm a", timezone)
        + " – " + formatAbsoluteTime(end, "h:mm a", timezone);
    }
    return from + " – " + to;
  }
  if (from) return "From " + from;
  if (to) return "Until " + to;
  return "Date range";
}
