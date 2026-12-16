import { EventHelper, type EventInterface } from "@churchapps/helpers";
import * as rrule from "rrule";
import { exceptionDayKeys, recurrenceBounds } from "../../../../helpers/recurrenceDates.js";

// Bundlers load rrule's ESM build; Node (the unit tests) loads its CJS build under `default`.
const RRule: typeof rrule.RRule = rrule.RRule ?? Reflect.get(rrule, "default").RRule;

const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
const toFloatingUtc = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()));

export class EventProcessor {
  static updateTime(data: unknown): EventInterface[] {
    if (!data || !Array.isArray(data)) return [];
    return data.flatMap((d: EventInterface) => {
      if (!d?.start) return [];
      const ev = { ...d };
      ev.start = new Date(d.start);
      if (isNaN(ev.start.getTime())) return [];
      // A missing end stays unset; formatTimeRange and eventDayKeys treat it as a single day.
      ev.end = ev.end ? new Date(ev.end) : undefined;
      return [ev];
    });
  }

  private static getRange(event: EventInterface, startDate: Date, endDate: Date): Date[] {
    try {
      const start = new Date(event.start!);
      const options = RRule.parseString(event.recurrenceRule!);
      options.dtstart = toFloatingUtc(start);
      if (options.until && options.until < toFloatingUtc(startDate)) return [];
      const rule = new RRule(options);
      const dates = rule.between(toFloatingUtc(startDate), toFloatingUtc(endDate), true);
      return dates.map((d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), start.getHours(), start.getMinutes(), start.getSeconds()));
    } catch (e) {
      console.error("Error in getRange:", e);
      return [];
    }
  }

  static expandEventsForMonth(allEvents: EventInterface[], month: Date): EventInterface[] {
    if (!allEvents || allEvents.length === 0) return [];

    const startRange = startOfMonth(month);
    const endRange = endOfMonth(month);

    const relevantEvents = allEvents.filter((event) => {
      if (!event.start) return false;
      const eventStart = new Date(event.start);

      // RRule applies UNTIL to the start of each occurrence. Its end can
      // still overlap this month when the last permitted start was earlier.
      if (event.recurrenceRule) return eventStart <= endRange;
      // Keep an event that overlaps the month, including one that began in the month before.
      if (!event.end) return eventStart >= startRange && eventStart <= endRange;
      const eventEnd = new Date(event.end);
      return eventStart <= endRange && (eventEnd > startRange || eventStart >= startRange);
    });

    const expandedEvents: EventInterface[] = [];

    for (const event of relevantEvents) {
      try {
        const excluded = exceptionDayKeys(event.exceptionDates);
        const start = new Date(event.start!);
        if (event.recurrenceRule) {
          const end = event.end ? new Date(event.end) : start;
          const { earliest, endFor } = recurrenceBounds(start, end, event.allDay, startRange);
          const dates = this.getRange(event, earliest, endRange);
          // Carry-ins do not count against the limit of 31 starts in the month.
          let inMonth = 0;
          for (const date of dates) {
            if (date >= startRange && ++inMonth > 31) break;
            if (excluded.has(EventHelper.calendarDateKey(date))) continue;
            const occurrenceEnd = event.end ? endFor(date) : undefined;
            if (date < startRange && (!occurrenceEnd || occurrenceEnd <= startRange)) continue;
            expandedEvents.push({ ...event, start: date, end: occurrenceEnd });
          }
        } else if (!excluded.has(EventHelper.calendarDateKey(start))) {
          expandedEvents.push({
            ...event,
            start,
            end: event.end ? new Date(event.end) : undefined
          });
        }
      } catch {
        // skip malformed event
      }
    }

    return expandedEvents;
  }
}
