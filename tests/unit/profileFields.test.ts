import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fieldLabelKeys, readField, writeField, type ProfileField } from "../../src/app/[sdSlug]/mobile/components/profile/profileFields.ts";

const original = { id: "person", name: { first: "Kim", last: "Park" }, contactInfo: { email: "kim@example.com" } };

describe("mobile profile changes", () => {
  it("round trips every supported field without altering the saved profile", () => {
    const baseline = structuredClone(original);
    for (const key of Object.keys(fieldLabelKeys) as ProfileField[]) {
      const value = key === "birthDate" || key === "anniversary" ? "2000-02-29" : "updated";
      const edited = writeField(original, key, value);
      assert.equal(readField(edited, key), value, key);
      assert.notStrictEqual(edited, original);
      if (!key.startsWith("name.")) assert.strictEqual(edited.name, original.name);
      if (!key.startsWith("contactInfo.")) assert.strictEqual(edited.contactInfo, original.contactInfo);
      assert.deepEqual(original, baseline);
    }
  });

  it("keeps edits to separate fields and preserves untouched values", () => {
    const renamed = writeField(original, "name.first", "Taylor");
    const moved = writeField(renamed, "contactInfo.city", "Paris");
    const edited = writeField(moved, "contactInfo.email", "");
    assert.equal(readField(edited, "contactInfo.email"), "");
    assert.equal(readField(moved, "contactInfo.email"), "kim@example.com");
    assert.equal(edited.contactInfo.city, "Paris");
    assert.deepEqual(edited.name, { first: "Taylor", last: "Park" });
    assert.equal(edited.id, original.id);
  });

  it("normalizes valid dates to UTC and leaves missing and invalid inputs blank", () => {
    assert.equal(readField({ ...original, birthDate: "2001-05-05T23:00:00-04:00" }, "birthDate"), "2001-05-06");
    assert.equal(readField({ ...original, anniversary: "unknown" }, "anniversary"), "");
    assert.equal(readField(original, "birthDate"), "");
    assert.equal(readField(original, "photo"), "");
    assert.equal(readField(original, "name.prefix"), "");
    assert.equal(readField(original, "contactInfo.mobilePhone"), "");
  });
});
