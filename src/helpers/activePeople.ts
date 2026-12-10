// B1App never lists Inactive or Deceased people, whatever the viewer's role (ChurchAppsSupport#1742).
// A person with no status counts as active.
const HIDDEN_STATUSES = ["inactive", "deceased"];

export const isActivePerson = (person: { membershipStatus?: string | null }) =>
  !HIDDEN_STATUSES.includes((person.membershipStatus || "").trim().toLowerCase());
