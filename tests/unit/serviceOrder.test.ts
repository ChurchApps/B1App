import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assignedPlans, includesTeam, replyConflict, serviceOptions, serviceOrder } from "../../src/helpers/serviceOrder.ts";

const order = [
  {
    id: "opening",
    itemType: "header",
    children: [
      { id: "music", itemType: "header", children: [{ id: "song", seconds: 720 }] },
      { id: "baptism", seconds: 360 }
    ]
  },
  { id: "message", positionId: "speaker", seconds: 1800 }
];
const rules = [
  { timeId: "early", planItemId: "baptism", excluded: true },
  { timeId: "late", planItemId: "message", positionId: "guest" }
];

describe("service order", () => {
  it("removes the baptism and its duration only for the first service", () => {
    const early = serviceOrder(order, rules, "early");
    assert.deepEqual(early[0].children?.map((c) => c.id), ["music"]);
    assert.equal(early[0].seconds, 720);
    assert.equal(early[1].positionId, "speaker");
    const late = serviceOrder(order, rules, "late");
    assert.equal(late[0].children?.[1].id, "baptism");
    assert.equal(late[0].seconds, 1080);
    assert.equal(late[1].positionId, "guest");
    assert.equal(order[1].positionId, "speaker");
  });

  it("hides excluded sections, empty parents and fully excluded orders", () => {
    const withoutMusic = [...rules, { timeId: "early", planItemId: "music", excluded: true }];
    assert.deepEqual(serviceOrder(order, withoutMusic, "early").map((i) => i.id), ["message"]);
    assert.deepEqual(serviceOrder(order, [...withoutMusic, { timeId: "early", planItemId: "message", excluded: true }], "early"), []);
  });

  it("retains the whole order without a service time", () => {
    assert.equal(serviceOrder(order, rules)[0].children?.length, 2);
    assert.equal(serviceOptions([], []).selected, undefined);
  });

  it("prefers a matching team, respects a manual selection and skips rehearsal", () => {
    const times = [
      { id: "late", teams: "Host, Kids", startTime: new Date(2030, 1, 3, 11) },
      { id: "early", teams: "Kids Worship", startTime: new Date(2030, 1, 3, 9) },
      { id: "rehearsal", teams: "Kids", serviceTimeType: "rehearsal" }
    ];
    assert.equal(includesTeam(times[1], "Kids"), false);
    assert.equal(serviceOptions(times, ["Kids"]).selected?.id, "late");
    assert.equal(serviceOptions(times, ["Kids"], "early").selected?.id, "early");
    assert.equal(serviceOptions(times, []).selected?.id, "early");
    assert.deepEqual(serviceOptions(times, []).services.map((t) => t.id), ["early", "late"]);
  });
});

it("checks the deadline and overlaps without blocking adjacent services", () => {
  const t = (hour: number) => ({ startTime: new Date(2030, 1, 3, hour), endTime: new Date(2030, 1, 3, hour + 2) });
  const now = t(8).startTime.getTime();
  assert.equal(replyConflict([t(9)], [t(11)], 0, now), null);
  assert.equal(replyConflict([t(9)], [t(10)], 0, now), "overlap");
  assert.equal(replyConflict([t(9)], [], 2, now), "closed");
  assert.equal(replyConflict([t(5)], [], 0, now), "closed");
});

describe("assigned plans", () => {
  it("keeps assignment order and skips missing positions, missing plans and undated services", () => {
    const assignments = ["second", "orphan", "first", "undated", "missing", "first"].map((positionId, i) => ({ id: String(i), positionId }));
    const positions = ["first", "second", "undated", "missing"].map((id) => ({ id, planId: "plan-" + id }));
    const plans = [
      { id: "plan-first", serviceDate: new Date("2026-02-22") },
      { id: "plan-second", serviceDate: new Date("2026-02-15") },
      { id: "plan-undated" }
    ];
    const schedule = assignedPlans(assignments, positions, plans);
    assert.deepEqual(schedule.map(({ assignment, position, plan }) => [assignment.id, position.id, plan.id]), [
      ["0", "second", "plan-second"],
      ["2", "first", "plan-first"],
      ["5", "first", "plan-first"]
    ]);
    assert.deepEqual(assignedPlans(assignments, positions), []);
    assert.deepEqual(assignedPlans(), []);
  });
});
