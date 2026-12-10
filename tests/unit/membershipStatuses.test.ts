import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseMembershipStatuses, resolveBaseStatus } from "../../src/helpers/MembershipStatuses.ts";

const raw = JSON.stringify({ custom: [{ name: "Deacon", base: "Member" }, { name: "Op Shop Volunteer", base: "Guest" }], hidden: ["Staff", "Guest"] });

describe("parseMembershipStatuses", () => {
  it("returns empty lists for missing or malformed settings", () => {
    for (const value of [undefined, "", "not json", "[]"]) assert.deepEqual(parseMembershipStatuses(value), { custom: [], hidden: [] });
  });

  it("keeps valid church statuses and never hides Guest or Visitor", () => {
    const config = parseMembershipStatuses(raw);
    assert.deepEqual(config.custom.map((c) => c.name), ["Deacon", "Op Shop Volunteer"]);
    assert.deepEqual(config.hidden, ["Staff"]);
  });

  it("drops built-in names, duplicates and statuses based on Deceased", () => {
    const config = parseMembershipStatuses({ custom: [{ name: "member", base: "Guest" }, { name: "Elder", base: "Member" }, { name: "elder", base: "Staff" }, { name: "Gone", base: "Deceased" }] });
    assert.deepEqual(config.custom, [{ name: "Elder", base: "Member" }]);
  });
});

describe("resolveBaseStatus", () => {
  const config = parseMembershipStatuses(raw);

  it("resolves a church status to the built-in it behaves like", () => {
    assert.equal(resolveBaseStatus("Deacon", config), "Member");
    assert.equal(resolveBaseStatus("op shop volunteer", config), "Guest");
  });

  it("leaves built-ins and unknown statuses unchanged", () => {
    assert.equal(resolveBaseStatus("Staff", config), "Staff");
    assert.equal(resolveBaseStatus("Mystery", config), "Mystery");
    assert.equal(resolveBaseStatus(undefined, config), "");
  });
});
