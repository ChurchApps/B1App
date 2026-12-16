import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { EventHelper } from "@churchapps/helpers";
import { buildOccurrences } from "../../src/helpers/EventOccurrences.ts";

const day = (d: number, h: number) => new Date(2026, 11, d, h);
const daily = { start: day(1, 9), end: day(1, 10), recurrenceRule: "FREQ=DAILY" };
describe("buildOccurrences", () => {
  before(async () => { await EventHelper.ensureInitialized(); });

  it("includes an ongoing series in local time", () => {
    const result = buildOccurrences([daily], day(2, 9), day(4, 9), 1);
    assert.deepEqual(result.map((o) => o.start), [day(2, 9)]);
  });

  it("counts only unskipped dates and includes the upper boundary", () => {
    const event = { ...daily, exceptionDates: [day(2, 9)] };
    const result = buildOccurrences([event], day(1, 11), day(3, 9), 1);
    assert.deepEqual(result.map((o) => o.start), [day(3, 9)]);
  });

  it("keeps the window exact for one-time events", () => {
    const result = buildOccurrences([{ start: day(4, 10) }, { start: day(4, 9) }], day(1, 11), day(4, 9));
    assert.deepEqual(result.map((o) => o.start), [day(4, 9)]);
  });

  it("skips malformed dates without losing the other events", () => {
    const result = buildOccurrences([{ start: day(2, 9), end: new Date(NaN) }, { start: day(3, 9) }], day(1, 11), day(4, 9));
    assert.deepEqual(result.map((o) => o.start), [day(3, 9)]);
  });
});

describe("recurring calendar dates", () => {
  before(async () => { await EventHelper.ensureInitialized(); });

  it("skips the specified local date and ignores malformed exception lists", () => {
    const events = [{ ...daily, exceptionDates: "[]" }, { ...daily, exceptionDates: ["2026-12-02"] }];
    const result = buildOccurrences(events, day(1, 9), day(3, 9));
    assert.deepEqual(result.map((o) => o.start.getDate()), [1, 2, 3, 1, 3]);
  });

  it("ends all-day occurrences at local midnight across both daylight saving changes", () => {
    for (const start of [new Date(2026, 2, 1), new Date(2026, 9, 25)]) {
      const offset = (days: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);
      const event = { start, end: offset(1), allDay: true, recurrenceRule: "FREQ=WEEKLY;COUNT=2" };
      const now = new Date(offset(8).getTime() - 1);
      const results = buildOccurrences([event], now, offset(9));
      assert.deepEqual(results.map((o) => [o.start, o.end]), [[offset(7), offset(8)]]);
      assert.deepEqual(buildOccurrences([event], new Date(offset(8).getTime() + 1), offset(9)), []);
    }
  });
});
