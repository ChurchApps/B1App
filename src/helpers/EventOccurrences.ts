import { EventHelper } from "@churchapps/helpers";
import type { EventInterface } from "@churchapps/helpers";
import { exceptionDayKeys, recurrenceBounds } from "./recurrenceDates.js";

export interface Occurrence { event: EventInterface; start: Date; end: Date; }

// Expands recurring events into concrete dates within [now, windowEnd]; call EventHelper.ensureInitialized() first.
export const buildOccurrences = (events: EventInterface[], now: Date, windowEnd: Date, perEvent = 5): Occurrence[] => {
  const result: Occurrence[] = [];
  if (perEvent <= 0 || windowEnd < now) return result;
  // EventHelper builds the rule in floating UTC. Search whole local days and
  // check the actual timestamps below, including across daylight saving changes.
  const through = new Date(Date.UTC(windowEnd.getFullYear(), windowEnd.getMonth(), windowEnd.getDate(), 23, 59, 59, 999));
  for (const event of events) {
    if (!event?.start) continue;
    const baseStart = new Date(event.start);
    if (isNaN(baseStart.getTime()) || baseStart > windowEnd) continue;
    const baseEnd = event.end ? new Date(event.end) : new Date(baseStart.getTime() + 60 * 60 * 1000);
    if (isNaN(baseEnd.getTime())) continue;

    if (event.recurrenceRule) {
      const { earliest, endFor } = recurrenceBounds(baseStart, baseEnd, event.allDay, now);
      const from = new Date(Date.UTC(earliest.getFullYear(), earliest.getMonth(), earliest.getDate()));
      const excluded = exceptionDayKeys(event.exceptionDates);
      let remaining = perEvent;
      try {
        // Stop expanding as soon as the requested number of occurrences is found.
        EventHelper.getFullRRule(event).between(from, through, true, (date: Date) => {
          const start = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), baseStart.getHours(), baseStart.getMinutes(), baseStart.getSeconds());
          if (start > windowEnd) return false;
          const end = endFor(start);
          if (end < now || excluded.has(EventHelper.calendarDateKey(start))) return true;
          result.push({ event, start, end });
          return --remaining > 0;
        });
      } catch {
        // Skip malformed recurrence rules.
      }
    } else if (baseEnd >= now) {
      result.push({ event, start: baseStart, end: baseEnd });
    }
  }
  return result;
};

// Curated-calendar rows carry the source event's id as realEventId.
export const eventPageId = (event: EventInterface & { realEventId?: string }) => event.realEventId || event.id || "";

const sameMeridiem = (a: string, b: string) => a.slice(-2) === b.slice(-2);

export const timeRange = (start: Date, end: Date, locale?: string) => {
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  const from = start.toLocaleTimeString(locale, opts);
  const to = end.toLocaleTimeString(locale, opts);
  return (sameMeridiem(from, to) ? from.replace(/\s?[AP]M$/i, "") : from) + " – " + to;
};

export const firstLine = (markdown?: string) => (markdown || "")
  .split(/\r?\n/).map((l) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`~]/g, "").trim())
  .find((l) => l.length > 0) || "";
