/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";
import { isMobilePath, mobileRuntimeCaching } from "./swCaching";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: mobileRuntimeCaching
});

serwist.addEventListeners();
serwist.setCatchHandler(async ({ request, url }) => {
  if (request.mode === "navigate" && isMobilePath(url.pathname)) {
    const directMatch = await self.caches.match(request);
    if (directMatch) return directMatch;

    const dashboardMatch = await self.caches.match("/mobile/dashboard");
    if (dashboardMatch) return dashboardMatch;

    if (url.pathname !== "/mobile/dashboard") {
      return Response.redirect("/mobile/dashboard", 302);
    }
  }

  return Response.error();
});

interface PushPayload {
  title?: string;
  body?: string;
  type?: string;
  contentId?: string;
  sentAt?: string;
  channel?: string;
  schemaVersion?: number;
  url?: string;
  link?: string;
  badgeCount?: number;
  personId?: string;
  conversationId?: string;
  innerType?: string;
  innerId?: string;
}

const safeParsePushData = (event: PushEvent): PushPayload => {
  if (!event.data) return {};

  try {
    return event.data.json() as PushPayload;
  } catch (jsonError) {
    try {
      const rawText = event.data.text();
      const parsed = JSON.parse(rawText) as PushPayload;
      return parsed;
    } catch (textError) {
      console.error("[webpush] push payload parse failed:", { jsonError, textError });
      return { body: event.data.text() };
    }
  }
};

const buildUrlForType = (type: string, id: string | undefined, payload: PushPayload): string | null => {
  switch (type) {
    case "plan":
    case "schedule": return id ? `/mobile/plans/${id}` : null;
    case "groupannouncement": return id ? `/mobile/groups/${id}?openChat=1&chatTab=announcements` : null;
    case "groupnote": return id ? `/mobile/groups/${id}?openChat=1&chatTab=notes` : null;
    // Event reminders share the "event" type; only request decisions open My Requests.
    case "event": return /was (approved|rejected)\b/i.test(payload.body || "") ? "/mobile/myRequests" : null;
    case "eventbooking": return "/mobile/myRequests";
    case "group": return id ? `/mobile/groups/${id}` : null;
    case "assignment": return "/mobile/plans";
    case "task":
    case "workflowcard": return id ? `/mobile/myTasks?task=${encodeURIComponent(id)}` : "/mobile/myTasks";
    case "privatemessage": {
      // Route's [id] is the other person's personId; conversationId is honored as a query param.
      const personId = payload.personId || id;
      if (!personId) return null;
      const convId = payload.conversationId || (payload.personId ? id : undefined);
      return convId ? `/mobile/messages/${personId}?conversationId=${convId}` : `/mobile/messages/${personId}`;
    }
  }
  return null;
};

const deriveClickUrl = (payload: PushPayload): string => {
  // Card notes link to B1 Admin; keep members in the app on the task (#1635).
  const inner = String(payload.innerType || "").toLowerCase();
  if (inner === "task" || inner === "workflowcard") return buildUrlForType(inner, payload.innerId, payload) || "/mobile/myTasks";

  const directUrl = payload.url || payload.link;
  if (typeof directUrl === "string" && directUrl.trim()) return directUrl;

  const type = String(payload.type || "").toLowerCase();

  // Generic notification wrapper: forward to the real inner content if provided.
  if (type === "notification" && payload.innerType) {
    const innerUrl = buildUrlForType(String(payload.innerType).toLowerCase(), payload.innerId, payload);
    if (innerUrl) return innerUrl;
  }

  const direct = buildUrlForType(type, payload.contentId, payload);
  if (direct) return direct;

  return "/mobile/notifications";
};

// True when an open client is already showing the notification's deep-link target.
// For conversation deep-links (conversationId query param) both the path and the
// conversation must match; otherwise a matching pathname is sufficient.
const clientMatchesTarget = (clientUrl: string, target: string): boolean => {
  try {
    const current = new URL(clientUrl);
    const wanted = new URL(target, self.location.origin);
    if (current.pathname !== wanted.pathname) return false;
    const wantedConversation = wanted.searchParams.get("conversationId");
    if (wantedConversation) return current.searchParams.get("conversationId") === wantedConversation;
    return true;
  } catch {
    return false;
  }
};

type BadgingWorkerNavigator = WorkerNavigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

const updateAppBadge = async (count: number) => {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  const nav = navigator as BadgingWorkerNavigator;

  try {
    if (normalized > 0) {
      if ("setAppBadge" in navigator && typeof nav.setAppBadge === "function") await nav.setAppBadge(normalized);
    } else if ("clearAppBadge" in navigator && typeof nav.clearAppBadge === "function") {
      await nav.clearAppBadge();
    }
  } catch {
    // Badging is best-effort.
  }
};

self.addEventListener("push", (event) => {
  const payload = safeParsePushData(event);
  const title = payload.title || "B1";
  const body = payload.body || "";
  const target = deriveClickUrl(payload);
  event.waitUntil(
    (async () => {
      // Badge always reflects the server count, even when the visible notification is suppressed.
      if (typeof payload.badgeCount === "number") await updateAppBadge(payload.badgeCount);

      try {
        // The server sends push even when a realtime socket delivery already succeeded, so the
        // SW is the dedup point: suppress the banner when a focused client is already on the target.
        const windowClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const alreadyViewing = windowClients.some((client) => {
          const wc = client as WindowClient;
          return (wc.focused || wc.visibilityState === "visible") && clientMatchesTarget(client.url, target);
        });
        if (alreadyViewing) return;

        await self.registration.showNotification(title, {
          body,
          // The church's own icon, the one its installed app uses; the worker runs on the church's host.
          icon: "/mobile/icon/192",
          badge: "/images/logo-icon.png",
          data: {
            ...payload,
            url: target,
            raw: payload
          },
          tag: payload.type && payload.contentId ? `${payload.type}:${payload.contentId}` : undefined
        });
      } catch (error) {
        console.error("[webpush] failed to show notification:", error);
        throw error;
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = (event.notification.data || {}) as PushPayload & { raw?: PushPayload };
  const target = typeof payload.url === "string" && payload.url
    ? payload.url
    : deriveClickUrl(payload.raw || payload);
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });

      // Prefer a client already on the target: just focus it, no navigation.
      const exact = clientList.find((client) => clientMatchesTarget(client.url, target)) as WindowClient | undefined;
      if (exact) {
        await exact.focus();
        return;
      }

      // Otherwise reuse an existing mobile client and navigate it to the target.
      const mobileClient = clientList.find((client) => {
        try {
          return new URL(client.url).pathname.startsWith("/mobile");
        } catch {
          return false;
        }
      }) as WindowClient | undefined;
      if (mobileClient) {
        await mobileClient.focus();
        try {
          await mobileClient.navigate(target);
        } catch {
          // If navigating an existing client fails, focus it and stop there.
        }
        return;
      }

      await self.clients.openWindow(target);
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data as { type?: string } | undefined;
  if (!data?.type) return;

  if (data.type === "B1_SKIP_WAITING") {
    self.skipWaiting();
  }
});
