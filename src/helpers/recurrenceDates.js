// @ts-check
import { EventHelper } from "@churchapps/helpers";

// An API date without a time is a calendar day. Parsing it as UTC midnight
// would cancel the previous day's occurrence west of Greenwich.
/** @param {unknown} values */
export function exceptionDayKeys(values) {
  const keys = new Set();
  if (Array.isArray(values)) {
    for (const value of values) {
      if (!(value instanceof Date) && typeof value !== "string") continue;
      const day = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value;
      keys.add(EventHelper.calendarDateKey(day));
    }
  }
  return keys;
}

/** @param {Date} date */
const calendarDay = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;

// Timed events keep their elapsed duration. All-day events keep their local
// end date and clock time even on a 23- or 25-hour day.
/**
 * @param {Date} start
 * @param {Date} end
 * @param {boolean | undefined} allDay
 * @param {Date} windowStart
 */
export function recurrenceBounds(start, end, allDay, windowStart) {
  const duration = Math.max(0, end.getTime() - start.getTime());
  if (!allDay || !duration) {
    return {
      earliest: new Date(windowStart.getTime() - duration),
      endFor: (/** @type {Date} */ date) => new Date(date.getTime() + duration)
    };
  }
  const days = calendarDay(end) - calendarDay(start);
  return {
    earliest: new Date(windowStart.getFullYear(), windowStart.getMonth(), windowStart.getDate() - days),
    endFor: (/** @type {Date} */ date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, end.getHours(), end.getMinutes(), end.getSeconds(), end.getMilliseconds())
  };
}

// The editor parses a partial rule before assigning DTSTART. Without an explicit
// weekday, rrule otherwise picks the day of the current UTC clock at mount.
/**
 * @param {string} rule
 * @param {Date} start
 */
export function editorRecurrenceRule(rule, start) {
  if (!/(?:^|;)FREQ=WEEKLY(?:;|$)/i.test(rule) || /(?:^|;)BYDAY=/i.test(rule) || !Number.isFinite(start.getTime())) return rule;
  const weekday = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][start.getDay()];
  return rule + ";BYDAY=" + weekday;
}
