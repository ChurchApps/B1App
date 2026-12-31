import type { LoginUserChurchInterface } from "@churchapps/helpers";

export interface ActForPerson {
  id: string;
  name: string;
}

/** Children the signed-in person may act for, from their sign-in. Only decides what to show; the Api checks each request. */
export const getActFor = (userChurch?: LoginUserChurchInterface | null): ActForPerson[] =>
  (userChurch as (LoginUserChurchInterface & { actFor?: ActForPerson[] }) | null | undefined)?.actFor || [];

/** "?personId=" for a child's list; nothing for your own, so it stays the same request (and cache entry) as before. */
export const forPersonQuery = (personId?: string) => (personId ? "?personId=" + encodeURIComponent(personId) : "");

/** Adds the child to the end of a query key, so refreshing the plain key refreshes everyone's. */
export const forPersonKey = (key: (string | undefined)[], personId?: string) => (personId ? [...key, personId] : key);
