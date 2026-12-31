import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayValue, isInvalidValue, toInputValue, toRequestValue, type MemberCustomField } from "../../src/helpers/memberCustomFields.ts";

const field = (type: string, extra: Partial<MemberCustomField> = {}): MemberCustomField => ({ key: "f", label: "F", type, mode: "edit", ...extra });
const skills = field("multiSelect", { choices: ["Sound", { value: "greet", label: "Greeting" }] });

describe("member custom fields", () => {
  it("reads stored text into an input and leaves out choices that no longer exist", () => {
    assert.deepEqual(toInputValue(skills, "[\"Sound\",\"Juggling\"]"), ["Sound"]);
    assert.deepEqual(toInputValue(skills, "not json"), []);
    assert.equal(toInputValue(field("select", { choices: ["S"] }), "XL"), "");
    assert.equal(toInputValue(field("boolean"), "1"), true);
    assert.equal(toInputValue(field("boolean")), false);
    assert.equal(toInputValue(field("date"), "2026-02-01T00:00:00"), "2026-02-01");
  });

  it("sends numbers as numbers and an empty value to clear", () => {
    assert.equal(toRequestValue(field("number"), "3"), 3);
    assert.equal(toRequestValue(field("number"), ""), "");
    assert.equal(toRequestValue(skills, []), "");
    assert.deepEqual(toRequestValue(skills, ["Sound"]), ["Sound"]);
    assert.equal(toRequestValue(field("boolean"), false), false);
  });

  it("shows labels, lists and yes or no", () => {
    assert.equal(displayValue(skills, "[\"Sound\",\"greet\"]", "Yes", "No"), "Sound, Greeting");
    assert.equal(displayValue(field("boolean"), "false", "Yes", "No"), "No");
    assert.equal(displayValue(field("boolean"), undefined, "Yes", "No"), "");
    assert.equal(displayValue(field("dateTime"), "2026-02-01T09:30", "Yes", "No"), "2026-02-01 09:30");
  });

  it("catches what the Api would refuse", () => {
    assert.equal(isInvalidValue(field("text", { required: true }), " "), true);
    assert.equal(isInvalidValue(field("text"), ""), false);
    assert.equal(isInvalidValue(field("number"), "1.5"), true);
    assert.equal(isInvalidValue(field("decimal"), "1.5"), false);
    assert.equal(isInvalidValue(field("number", { validation: { min: 1, max: 4 } }), "5"), true);
    assert.equal(isInvalidValue(field("email"), "nope"), true);
    for (const bad of ["example.com", "http://example.com", "javascript:alert(1)", "//example.com"]) assert.equal(isInvalidValue(field("url"), bad), true, bad);
    assert.equal(isInvalidValue(field("url"), "https://example.com/a"), false);
    assert.equal(isInvalidValue(field("text", { validation: { pattern: "^[A-Z]+$" } }), "abc"), true);
  });
});
