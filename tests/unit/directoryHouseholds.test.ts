import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDirectoryHouseholds, householdAddresses, householdMatches } from "../../src/helpers/directoryHouseholds.ts";

const person = (id: string, first: string, last: string, householdId?: string, householdRole?: string, extra: object = {}): any =>
  ({ id, name: { first, last, display: `${first} ${last}`.trim() }, householdId, householdRole, contactInfo: {}, ...extra });

const john = person("1", "John", "Smith", "h1", "Head");
const mary = person("2", "Mary", "Smith", "h1", "Spouse", { photo: "m.png" });
const emma = person("3", "Emma", "Smith", "h1", "Child");

describe("buildDirectoryHouseholds", () => {
  it("names the couple, lists the rest, and uses a photo one of them has", () => {
    const [h] = buildDirectoryHouseholds([emma, mary, john]);
    assert.equal(h.name, "Smith, John & Mary");
    assert.deepEqual(h.others, ["Emma"]);
    assert.deepEqual(h.members.map((m) => m.id), ["1", "2", "3"]);
    assert.equal(h.photoPerson.id, "2");
  });
  it("does not hint at a member the Api left out", () => {
    const [h] = buildDirectoryHouseholds([mary, emma]);
    assert.equal(h.name, "Smith, Mary");
    assert.deepEqual(h.others, ["Emma"]);
  });
  it("shows a different surname", () => {
    assert.equal(buildDirectoryHouseholds([john, person("4", "Ann", "Jones", "h1", "Spouse")])[0].name, "Smith, John & Ann Jones");
  });
  it("keeps people with no household apart and sorts by last name", () => {
    const names = buildDirectoryHouseholds([john, person("5", "Zed", "Adams"), person("6", "Amy", "Adams"), person("7", "Cher", "")]).map((h) => h.name);
    assert.deepEqual(names, ["Adams, Amy", "Adams, Zed", "Cher", "Smith, John"]);
  });
  const child = (id: string, first: string, householdOrder?: number) => person(id, first, "Smith", "h1", "Child", { householdOrder });
  it("lists children in the order the Api gives, not by name", () => {
    const [h] = buildDirectoryHouseholds([child("a", "Anna", 4), child("c", "Caleb", 3), john, child("l", "Luke", 2), mary]);
    assert.deepEqual(h.members.map((m) => m.id), ["1", "2", "l", "c", "a"]);
    assert.deepEqual(h.others, ["Luke", "Caleb", "Anna"]);
  });
  it("lists children by name when the Api gives no order", () => {
    const [h] = buildDirectoryHouseholds([child("l", "Luke"), child("a", "Anna"), john, child("c", "Caleb"), mary]);
    assert.deepEqual(h.others, ["Anna", "Caleb", "Luke"]);
  });
  it("puts a child with no order after the ones that have one", () => {
    const [h] = buildDirectoryHouseholds([child("a", "Anna"), child("c", "Caleb", 3), john, child("l", "Luke", 2)]);
    assert.deepEqual(h.others, ["Luke", "Caleb", "Anna"]);
  });
});

describe("householdMatches", () => {
  const [h] = buildDirectoryHouseholds([john, mary, emma]);
  it("finds a family by any member's first name", () => {
    assert.equal(householdMatches(h, "emma"), true);
    assert.equal(householdMatches(h, "mary smith"), true);
    assert.equal(householdMatches(h, "Noah"), false);
  });
});

describe("householdAddresses", () => {
  it("prints a shared address once and skips members without one", () => {
    const home = { contactInfo: { address1: "1 Main", city: "Tulsa", state: "OK", zip: "74101" } };
    const result = householdAddresses([{ ...john, ...home }, { ...mary, ...home }, emma]);
    assert.equal(result.length, 1);
    assert.deepEqual(result[0].lines, ["1 Main", "Tulsa, OK, 74101"]);
    assert.equal(result[0].people.length, 2);
  });
});
