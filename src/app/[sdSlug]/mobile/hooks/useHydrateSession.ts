"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { ApiHelper, UserHelper } from "@churchapps/apphelper";
import type { LoginResponseInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { EnvironmentHelper } from "@/helpers";
import { jwtIsLive, jwtUserId, loadSavedSession, readCookie, usableSession } from "@/helpers/signedInCaches";
import { applySavedSession, clearSession, hydrateUserSession } from "./hydrateUserSession";

type HydrationStatus = "idle" | "hydrating" | "ready" | "anonymous" | "error";

function readQueryParam(name: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  return new URLSearchParams(window.location.search).get(name) || undefined;
}

function clearAuthParamsFromUrl() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const hadJwt = url.searchParams.has("jwt");
  const hadAuth = url.searchParams.has("auth");
  if (!hadJwt && !hadAuth) return;
  url.searchParams.delete("jwt");
  url.searchParams.delete("auth");
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}

function getLoginPayload(): { jwt: string } | { authGuid: string } | null {
  const authGuid = readQueryParam("auth");
  if (authGuid) return { authGuid };

  const jwt = readQueryParam("jwt") || readCookie("jwt");
  if (jwt) return { jwt };

  return null;
}

function getChurchId(): string | undefined {
  return readQueryParam("churchId");
}

// How long to wait for a new token when the saved one has expired, before opening on saved data anyway.
const REFRESH_WAIT_MS = 8000;

// ApiHelper.postAnonymous drops the status code, and only a 401 means the sign-in itself was refused.
async function postLogin(payload: { jwt: string } | { authGuid: string }): Promise<{ resp?: LoginResponseInterface; rejected: boolean }> {
  try {
    const response = await fetch(ApiHelper.getConfig("MembershipApi").url + "/users/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!response.ok) return { rejected: response.status === 401 };
    const resp: LoginResponseInterface = await response.json();
    return resp?.user ? { resp, rejected: false } : { rejected: false };
  } catch {
    return { rejected: false };
  }
}

export function useHydrateSession(): HydrationStatus {
  const params = useParams<{ sdSlug?: string }>();
  const sdSlug = params?.sdSlug;
  const context = useContext(UserContext);
  // Members-only website pages use this too, outside the app's query provider.
  const queryClient = useContext(QueryClientContext);
  const [status, setStatus] = useState<HydrationStatus>("idle");

  const contextRef = useRef(context);
  useEffect(() => { contextRef.current = context; });

  useEffect(() => {
    let cancelled = false;
    let stopRetrying = () => {};

    const hydrate = async () => {
      // This effect runs before MobileClientLayout's useEffect. Without this, the
      // login post throws "API configuration not found" and the member looks signed out.
      EnvironmentHelper.init();
      const loginPayload = getLoginPayload();
      const churchId = getChurchId();

      // An explicit auth handoff in the URL should win over any existing
      // in-memory session so account switching works reliably.
      if (!loginPayload && UserHelper.user?.id && UserHelper.currentUserChurch) {
        if (!cancelled) setStatus("ready");
        return;
      }

      if (!loginPayload) {
        if (!cancelled) setStatus("anonymous");
        return;
      }

      if (!cancelled) setStatus("hydrating");

      const cookieJwt = readCookie("jwt");
      const fromUrl = !!(readQueryParam("auth") || readQueryParam("jwt") || churchId);
      const saved = fromUrl ? null : usableSession(await loadSavedSession(), jwtUserId(cookieJwt), sdSlug);
      if (cancelled) return;

      // Signing out, or in as someone else, replaces the cookie. A login response that lands after that must not
      // write the session: it would undo the sign-out. A superseded run must not either.
      let sentJwt = cookieJwt;
      const isCurrent = () => !cancelled && readCookie("jwt") === sentJwt;

      let opened = false;
      const openSaved = () => {
        if (!saved || opened || !isCurrent()) return;
        opened = true;
        applySavedSession(saved, contextRef.current);
        setStatus("ready");
      };

      const live = !!saved && jwtIsLive(saved.userChurch?.jwt);
      if (live) openSaved();
      const waitLimit = saved && !live ? setTimeout(openSaved, REFRESH_WAIT_MS) : undefined;

      const refresh = async (): Promise<boolean> => {
        sentJwt = readCookie("jwt");
        const { resp, rejected } = await postLogin(fromUrl ? loginPayload : { jwt: sentJwt || "" });
        if (!isCurrent()) return true;

        if (resp) {
          const openedOnSaved = opened;
          await hydrateUserSession(resp, contextRef.current, { sdSlug, churchId, writeCookies: true, queryClient, background: openedOnSaved && jwtIsLive(saved?.userChurch?.jwt), isCurrent });
          clearTimeout(waitLimit);
          if (cancelled) return true;
          clearAuthParamsFromUrl();
          setStatus("ready");
          // Screens that opened on an expired token have failed loads to repeat.
          if (openedOnSaved && !live) void queryClient?.invalidateQueries();
          return true;
        }

        clearTimeout(waitLimit);
        if (rejected || !saved) {
          if (rejected && !fromUrl) await clearSession(contextRef.current, queryClient);
          if (!cancelled) setStatus("anonymous");
          return true;
        }
        // Offline, or the Api is having trouble: that is no reason to sign anyone out.
        openSaved();
        return false;
      };

      if (await refresh()) return;

      let busy = false;
      const retry = () => {
        if (busy || document.visibilityState === "hidden") return;
        if (!readCookie("jwt")) { stopRetrying(); return; }
        busy = true;
        void refresh().then((done) => { if (done) stopRetrying(); }).finally(() => { busy = false; });
      };
      stopRetrying = () => {
        window.removeEventListener("online", retry);
        document.removeEventListener("visibilitychange", retry);
      };
      if (cancelled) return;
      window.addEventListener("online", retry);
      document.addEventListener("visibilitychange", retry);
    };

    hydrate().catch(() => { if (!cancelled) setStatus("anonymous"); });
    return () => { cancelled = true; stopRetrying(); };
  }, [sdSlug]);

  return status;
}
