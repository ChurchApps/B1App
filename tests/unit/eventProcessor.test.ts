import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { editorRecurrenceRule } from "../../src/helpers/recurrenceDates.js";
import { EventProcessor } from "../../src/app/[sdSlug]/mobile/helpers/eventProcessor.ts";

const december = new Date(2026, 11, 1);
const starts = (events: { start?: Date | string }[]) => events.map((e) => new Date(e.start!).getTime());

describe("EventProcessor.expandEventsForMonth", () => {
  it("keeps the carry-in and the 31st for a daily series that runs past midnight", () => {
    const start = new Date(2026, 10, 30, 22, 0);
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    const events = EventProcessor.updateTime([{ id: "E1", start, end, recurrenceRule: "FREQ=DAILY" }]);
    const result = starts(EventProcessor.expandEventsForMonth(events, december));
    assert.ok(result.includes(new Date(2026, 10, 30, 22, 0).getTime()), "includes Nov 30 22:00 carry-in");
    assert.ok(result.includes(new Date(2026, 11, 31, 22, 0).getTime()), "includes Dec 31 22:00");
    assert.equal(result.length, 32);
  });

  it("keeps every December occurrence of a two-day daily series", () => {
    const start = new Date(2026, 10, 25, 22, 0);
    const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000);
    const events = EventProcessor.updateTime([{ id: "E2", start, end, recurrenceRule: "FREQ=DAILY" }]);
    const result = starts(EventProcessor.expandEventsForMonth(events, december));
    assert.ok(result.includes(new Date(2026, 11, 31, 22, 0).getTime()), "includes Dec 31 22:00");
  });

  it("drops a non-recurring event from an earlier month that has no end", () => {
    const events = EventProcessor.updateTime([{ id: "E3", start: new Date(2026, 10, 30, 20, 0) }]);
    assert.equal(events[0].end, undefined);
    assert.equal(EventProcessor.expandEventsForMonth(events, december).length, 0);
  });

  it("keeps a non-recurring event that ends in the month", () => {
    const events = EventProcessor.updateTime([{ id: "E4", start: new Date(2026, 10, 30, 20, 0), end: new Date(2026, 11, 1, 10, 0) }]);
    assert.equal(EventProcessor.expandEventsForMonth(events, december).length, 1);
  });

  it("expands a recurring series with no end only inside the month", () => {
    const events = EventProcessor.updateTime([{ id: "E5", start: new Date(2026, 0, 1, 9, 0), recurrenceRule: "FREQ=DAILY" }]);
    const result = EventProcessor.expandEventsForMonth(events, december);
    assert.equal(result.length, 31);
    assert.equal(new Date(result[0].start!).getTime(), new Date(2026, 11, 1, 9, 0).getTime());
    assert.equal(result[0].end, undefined);
  });
});

describe("EventProcessor month boundaries", () => {
  it("keeps the last overnight occurrence when UNTIL is in the prior month", () => {
    const start = new Date(2026, 10, 1, 22);
    const end = new Date(2026, 10, 2, 2);
    const events = EventProcessor.updateTime([{ start, end, recurrenceRule: "FREQ=DAILY;UNTIL=20261130T230000Z" }]);
    const result = EventProcessor.expandEventsForMonth(events, december);
    assert.deepEqual(starts(result), [new Date(2026, 10, 30, 22).getTime()]);
  });

  it("does not turn an event with no start into a new occurrence today", () => {
    assert.deepEqual(EventProcessor.updateTime([{ id: "missing" }, null, { start: "bad" }]), []);
  });
});

describe("mobile recurring calendar dates", () => {
  it("applies date-only exceptions even after a malformed exception list", () => {
    const daily = { start: new Date(2026, 11, 1, 9), recurrenceRule: "FREQ=DAILY;COUNT=3" };
    const events = EventProcessor.updateTime([{ ...daily, exceptionDates: "[]" }, { ...daily, exceptionDates: ["2026-12-02"] }]);
    const result = EventProcessor.expandEventsForMonth(events, december);
    assert.deepEqual(result.map((e) => new Date(e.start!).getDate()), [1, 2, 3, 1, 3]);
  });

  it("keeps the exclusive all-day end on the right day across spring and fall", () => {
    for (const start of [new Date(2026, 2, 1), new Date(2026, 9, 25)]) {
      const offset = (days: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);
      const event = { start, end: offset(1), allDay: true, recurrenceRule: "FREQ=WEEKLY;COUNT=2" };
      const results = EventProcessor.expandEventsForMonth([event], offset(7));
      assert.equal(results.at(-1)?.end?.getTime(), offset(8).getTime());
    }
  });
});

describe("weekly editor rules", () => {
  it("pins a weekly series to the selected local date even when UTC is on another day", () => {
    const wednesday = new Date(2026, 11, 16, 18);
    const rule = editorRecurrenceRule("FREQ=WEEKLY;INTERVAL=1", wednesday);
    assert.equal(rule, "FREQ=WEEKLY;INTERVAL=1;BYDAY=WE");
    assert.equal(editorRecurrenceRule(rule, wednesday), rule);
    assert.equal(editorRecurrenceRule("FREQ=WEEKLY", new Date(2026, 11, 20)), "FREQ=WEEKLY;BYDAY=SU");
  });

  it("preserves selected weekdays, other frequencies and incomplete dates", () => {
    for (const rule of ["FREQ=WEEKLY;BYDAY=MO,TH", "FREQ=DAILY", "FREQ=MONTHLY", ""]) {
      assert.equal(editorRecurrenceRule(rule, new Date(2026, 11, 16)), rule);
    }
    assert.equal(editorRecurrenceRule("FREQ=WEEKLY", new Date(NaN)), "FREQ=WEEKLY");
  });
});
