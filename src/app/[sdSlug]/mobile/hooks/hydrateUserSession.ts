"use client";

import { ApiHelper, UserHelper } from "@churchapps/apphelper";
import type { LoginResponseInterface, LoginUserChurchInterface, PersonInterface, UserContextInterface } from "@churchapps/helpers";
import type { QueryClient } from "@tanstack/react-query";
import { PersonHelper } from "@/helpers";
import { clearSignedInCaches, loadSavedSession, saveSession, type SavedSession } from "@/helpers/signedInCaches";

export type SessionContext = Pick<UserContextInterface, "setUser" | "setUserChurches" | "setUserChurch" | "setPerson">;

export interface HydrateOptions {
  sdSlug?: string;
  churchId?: string;
  writeCookies?: boolean;
  queryClient?: QueryClient;
  /** Screens are already up on the saved session: keep its tokens until the new ones are in. */
  background?: boolean;
  /** False once this sign-in has been overtaken by a sign-out or another person signing in. */
  isCurrent?: () => boolean;
}

/** Forgets the signed-in person: what is on screen, in memory and stored on this device. */
export async function clearSession(context: SessionContext | undefined, queryClient?: QueryClient): Promise<void> {
  ApiHelper.clearPermissions();
  UserHelper.user = null!;
  UserHelper.userChurches = [];
  UserHelper.currentUserChurch = null!;
  UserHelper.person = null!;
  PersonHelper.person = null!;
  context?.setUser(null!);
  context?.setPerson(null!);
  context?.setUserChurches(null!);
  context?.setUserChurch(null!);
  queryClient?.clear();
  await clearSignedInCaches();
}

/** Opens the app as the person saved on this device, without the network. */
export function applySavedSession(saved: SavedSession, context: SessionContext | undefined) {
  UserHelper.user = saved.user;
  UserHelper.userChurches = saved.userChurches;
  UserHelper.currentUserChurch = saved.userChurch!;
  UserHelper.setupApiHelper(saved.userChurch!);
  if (saved.person) {
    UserHelper.person = saved.person;
    PersonHelper.person = saved.person;
  }
  context?.setUser(saved.user);
  context?.setUserChurches(saved.userChurches);
  context?.setUserChurch(saved.userChurch!);
  if (saved.person) context?.setPerson(saved.person);
}

export async function hydrateUserSession(
  resp: LoginResponseInterface,
  context: SessionContext | undefined,
  options: HydrateOptions = {}
): Promise<PersonInterface | null> {
  const { sdSlug, churchId, writeCookies = false, queryClient, background = false, isCurrent = () => true } = options;

  if (writeCookies && (await loadSavedSession())?.userId !== resp.user.id) {
    // Someone else, or nobody we know of, used this device last. Drop what they left before loading anything.
    queryClient?.clear();
    await clearSignedInCaches();
  }
  if (!isCurrent()) return null;

  if (!background) ApiHelper.setDefaultPermissions(resp.user.jwt!);
  (resp.userChurches || []).forEach((uc) => { if (!uc.apis) uc.apis = []; });
  UserHelper.user = resp.user;
  UserHelper.userChurches = resp.userChurches || [];

  let matched: LoginUserChurchInterface | null | undefined = null;
  if (churchId) {
    matched = UserHelper.userChurches?.find((uc) => uc.church?.id === churchId);
  }
  if (!matched && sdSlug) {
    matched = UserHelper.userChurches?.find(
      (uc) => uc.church?.subDomain?.toLowerCase() === sdSlug.toLowerCase()
    );
  }

  if (!matched && (churchId || sdSlug)) {
    try {
      const selectedChurch: LoginUserChurchInterface = await ApiHelper.post(
        "/churches/select",
        churchId ? { churchId } : { subDomain: sdSlug },
        "MembershipApi"
      );
      if (!isCurrent()) return null;
      if (selectedChurch) {
        if (!selectedChurch.apis) selectedChurch.apis = [];
        const existingIndex = UserHelper.userChurches.findIndex((uc) => uc.church?.id === selectedChurch.church?.id);
        if (existingIndex >= 0) UserHelper.userChurches[existingIndex] = selectedChurch;
        else UserHelper.userChurches.push(selectedChurch);
        matched = selectedChurch;
      }
    } catch {
    }
  }

  const target = matched || (churchId || sdSlug ? null : UserHelper.userChurches?.[0]);
  if (target) {
    UserHelper.currentUserChurch = target;
    UserHelper.setupApiHelper(target);
  }

  let person: PersonInterface | null = null;
  const personId = UserHelper.currentUserChurch?.person?.id;
  const currentChurchId = UserHelper.currentUserChurch?.church?.id;
  if (personId) {
    try {
      person = await ApiHelper.get(`/people/${personId}`, "MembershipApi");
    } catch {
      if (currentChurchId) {
        try {
          person = await ApiHelper.get(`/people/claim/${currentChurchId}`, "MembershipApi");
        } catch {
        }
      }
    }
  } else if (currentChurchId) {
    try {
      person = await ApiHelper.get(`/people/claim/${currentChurchId}`, "MembershipApi");
    } catch {
    }
  }
  if (!isCurrent()) return null;
  if (person) {
    UserHelper.person = person;
    if (writeCookies) PersonHelper.person = person;
  }

  context?.setUser(UserHelper.user);
  context?.setUserChurches(UserHelper.userChurches);
  if (UserHelper.currentUserChurch) context?.setUserChurch(UserHelper.currentUserChurch);
  if (person) context?.setPerson(person);

  if (writeCookies && typeof document !== "undefined") {
    // Outlive the 2-day jwt plus the Api's 30-day refresh window, so an expired jwt can still be traded for a new one.
    const maxAge = 32 * 24 * 60 * 60;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `jwt=${resp.user.jwt}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    document.cookie = `name=${encodeURIComponent(`${resp.user.firstName || ""} ${resp.user.lastName || ""}`.trim())}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    document.cookie = `email=${encodeURIComponent(resp.user.email || "")}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    const lastChurchId = UserHelper.currentUserChurch?.church?.id;
    if (lastChurchId) {
      document.cookie = `lastChurchId=${lastChurchId}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    }
    void saveSession({
      sdSlug: sdSlug || "",
      user: UserHelper.user,
      userChurches: UserHelper.userChurches,
      userChurch: UserHelper.currentUserChurch || null,
      person: person || (UserHelper.person?.id === personId ? UserHelper.person : null)
    });
  }

  return person;
}
