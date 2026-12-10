import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isActivePerson } from "../../src/helpers/activePeople.ts";

describe("isActivePerson", () => {
  it("hides Inactive and Deceased, in any case", () => {
    assert.equal(isActivePerson({ membershipStatus: "Inactive" }), false);
    assert.equal(isActivePerson({ membershipStatus: "Deceased" }), false);
    assert.equal(isActivePerson({ membershipStatus: "inactive" }), false);
  });
  it("keeps Member, Visitor and people with no status", () => {
    assert.equal(isActivePerson({ membershipStatus: "Member" }), true);
    assert.equal(isActivePerson({ membershipStatus: "Visitor" }), true);
    assert.equal(isActivePerson({}), true);
    assert.equal(isActivePerson({ membershipStatus: null }), true);
  });
});
