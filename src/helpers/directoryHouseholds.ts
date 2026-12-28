import type { PersonInterface } from "@churchapps/helpers";

export interface DirectoryHousehold {
  id: string;
  name: string; // "Clark, Donald & Carol"
  sortName: string;
  photoPerson: PersonInterface;
  others: string[]; // first names of members the title leaves out
  members: PersonInterface[];
}

export interface HouseholdAddress { lines: string[]; people: PersonInterface[] }

const ROLE_ORDER: Record<string, number> = { Head: 0, Spouse: 1, Child: 2 };
const rank = (p: PersonInterface) => ROLE_ORDER[p.householdRole || ""] ?? 3;
// The Api's place in the family (oldest child first); it doesn't send birth dates to members.
const order = (p: PersonInterface) => (p as { householdOrder?: number }).householdOrder ?? Number.MAX_SAFE_INTEGER;
const display = (p: PersonInterface) => p.name?.display || [p.name?.first, p.name?.last].filter(Boolean).join(" ");
const firstName = (p: PersonInterface) => p.name?.nick || p.name?.first || display(p);
const lastName = (p: PersonInterface) => (p.name?.last || "").trim();

// Groups the people the Api already let this viewer see. Names come from those people alone, never from the
// stored household, so someone hidden from the directory isn't named by their family's entry.
export const buildDirectoryHouseholds = (people: PersonInterface[]): DirectoryHousehold[] => {
  const groups = new Map<string, PersonInterface[]>();
  people.forEach((p) => {
    const id = p.householdId || p.id || "";
    groups.set(id, [...(groups.get(id) || []), p]);
  });

  return Array.from(groups, ([id, group]) => {
    const members = [...group].sort((a, b) => rank(a) - rank(b) || order(a) - order(b) || display(a).localeCompare(display(b)));
    const couple = members.filter((m) => rank(m) < 2);
    const titled = couple.length > 0 ? couple : members.slice(0, 1);
    const last = lastName(titled[0]);
    const label = (p: PersonInterface) => {
      const own = lastName(p);
      return own && own.toLowerCase() !== last.toLowerCase() ? `${firstName(p)} ${own}` : firstName(p);
    };
    const firsts = titled.map(label).join(" & ");
    return {
      id,
      name: last ? `${last}, ${firsts}` : firsts,
      sortName: last || firsts,
      photoPerson: titled.find((m) => m.photo) || titled[0],
      others: members.filter((m) => !titled.includes(m)).map(label),
      members
    };
  }).sort((a, b) => a.sortName.localeCompare(b.sortName) || a.name.localeCompare(b.name));
};

export const householdMatches = (household: DirectoryHousehold, term: string) => {
  const needle = term.trim().toLowerCase();
  if (!needle) return true;
  if (household.name.toLowerCase().includes(needle)) return true;
  return household.members.some((m) => [display(m), `${m.name?.first || ""} ${m.name?.last || ""}`, m.name?.nick || ""].some((n) => n.toLowerCase().includes(needle)));
};

// Each distinct address once, with whoever shares it.
export const householdAddresses = (members: PersonInterface[]): HouseholdAddress[] => {
  const result = new Map<string, HouseholdAddress>();
  members.forEach((m) => {
    const c = m.contactInfo || {};
    const lines = [[c.address1, c.address2].filter(Boolean).join(", "), [c.city, c.state, c.zip].filter(Boolean).join(", ")].filter(Boolean);
    if (lines.length === 0) return;
    const key = lines.join("|").toLowerCase();
    const existing = result.get(key);
    if (existing) existing.people.push(m);
    else result.set(key, { lines, people: [m] });
  });
  return Array.from(result.values());
};
