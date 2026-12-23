import { del, get, set } from "idb-keyval";
import type { LoginUserChurchInterface, PersonInterface, UserInterface } from "@churchapps/helpers";

export const MOBILE_QUERY_CACHE_KEY = "b1-mobile-query-cache";
export const SAVED_SESSION_KEY = "b1-mobile-session";

// The service worker keys what it stores by URL alone, so signed-in API responses and pages must go when the
// person signs out or the next person on this device could be served them. Only the precached build files stay,
// plus B1Admin's offline screen, which shares the origin on self-hosted installs.
export async function clearSignedInCaches(): Promise<void> {
  await Promise.allSettled([
    // Wrapped because del() throws straight away when the browser has IndexedDB blocked.
    (async () => del(MOBILE_QUERY_CACHE_KEY))(),
    (async () => del(SAVED_SESSION_KEY))(),
    (async () => {
      if (typeof caches === "undefined") return;
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !name.includes("-precache-") && !name.startsWith("b1admin-")).map((name) => caches.delete(name)));
    })()
  ]);
}

const SAVED_SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// The last session that signed in on this device, so the app opens without waiting for (or without) the network.
export interface SavedSession {
  userId: string;
  sdSlug: string;
  savedAt: number;
  user: UserInterface;
  userChurches: LoginUserChurchInterface[];
  userChurch: LoginUserChurchInterface | null;
  person: PersonInterface | null;
}

const jwtPayload = (jwt?: string): { id?: string; exp?: number } => {
  try {
    const part = (jwt || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)) || {};
  } catch {
    return {};
  }
};

export const jwtUserId = (jwt?: string): string => jwtPayload(jwt).id || "";

export const jwtIsLive = (jwt?: string, now = Date.now()): boolean => (jwtPayload(jwt).exp || 0) * 1000 > now + 60 * 1000;

export const readCookie = (name: string): string | undefined => {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split(";").map((c) => c.trim().split("=")).find(([k]) => k === name);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
};

/** The person this device is signed in as, from the cookie that sign-out removes. "" when signed out. */
export const signedInUserId = (): string => jwtUserId(readCookie("jwt"));

// Only the person who holds the current cookie may see a saved session: never someone who signed out, or whoever
// used this device before them.
export const usableSession = (saved: SavedSession | undefined, userId: string, sdSlug?: string, now = Date.now()): SavedSession | null => {
  if (!saved?.user || !saved.userChurch || !userId || saved.userId !== userId) return null;
  if (saved.sdSlug !== (sdSlug || "").toLowerCase() || now - saved.savedAt > SAVED_SESSION_MAX_AGE) return null;
  return saved;
};

export const loadSavedSession = async (): Promise<SavedSession | undefined> => {
  try {
    return await get<SavedSession>(SAVED_SESSION_KEY);
  } catch {
    return undefined;
  }
};

export const saveSession = async (session: Omit<SavedSession, "userId" | "savedAt">): Promise<void> => {
  try {
    await set(SAVED_SESSION_KEY, { ...session, sdSlug: session.sdSlug.toLowerCase(), userId: session.user.id || "", savedAt: Date.now() });
  } catch { /* IndexedDB blocked: the app signs in over the network each time */ }
};
