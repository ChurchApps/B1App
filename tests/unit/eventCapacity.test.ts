import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventSpots, registrationWindow } from "../../src/components/registration/eventCapacity.ts";

describe("eventSpots", () => {
  it("counts the people being registered now, not one per sign-up", () => {
    assert.deepEqual(eventSpots(10, 7, 3), { spotsLeft: 3, isFull: false, overCapacity: false });
    assert.deepEqual(eventSpots(10, 8, 3), { spotsLeft: 2, isFull: false, overCapacity: true });
  });

  it("is full when nobody else fits, including events already over their limit", () => {
    assert.deepEqual(eventSpots(10, 10, 1), { spotsLeft: 0, isFull: true, overCapacity: true });
    assert.deepEqual(eventSpots(10, 13, 1), { spotsLeft: 0, isFull: true, overCapacity: true });
  });

  it("never fills an event without a limit", () => {
    for (const capacity of [null, undefined, 0]) assert.deepEqual(eventSpots(capacity, 500, 10), { spotsLeft: null, isFull: false, overCapacity: false });
  });
});

describe("registration window", () => {
  it("includes both endpoints and allows unbounded registration", () => {
    const now = new Date("2026-07-08T12:30:00Z");
    assert.equal(registrationWindow({}, now), "open");
    assert.equal(registrationWindow({ registrationOpenDate: now, registrationCloseDate: now }, now), "open");
    assert.equal(registrationWindow({ registrationOpenDate: "2026-07-08T12:30:01Z" }, now), "upcoming");
    assert.equal(registrationWindow({ registrationCloseDate: "2026-07-08T12:29:59Z" }, now), "closed");
  });
});
