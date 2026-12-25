"use client";

import { useEffect, useState } from "react";
import { NotificationService, type NotificationCounts } from "@churchapps/apphelper";
import type { UserContextInterface } from "@churchapps/helpers";
import { formatNotificationError, getSocketDiagnostics, setAppBadge } from "@/helpers";

const EMPTY_COUNTS: NotificationCounts = { notificationCount: 0, pmCount: 0 };

export const useRealtimeNotifications = (context: UserContextInterface | null | undefined) => {
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const service = NotificationService.getInstance();
  const personId = context?.person?.id;
  const churchId = context?.userChurch?.church?.id;
  const hasJwt = !!context?.userChurch?.jwt;
  const { valid, compatible } = getSocketDiagnostics();

  useEffect(() => {
    if (!personId || !churchId) {
      setCounts(EMPTY_COUNTS);
      return;
    }

    let active = true;
    const unsubscribe = service.subscribe(({ notificationCount, pmCount }) => {
      setCounts({ notificationCount: Number(notificationCount), pmCount: Number(pmCount) });
    });

    if (valid && compatible) {
      service.initialize(context).catch((error) => {
        if (!active) return;
        console.error("[notifications] Realtime initialization failed:", formatNotificationError(error));
        return service.refresh();
      });
    } else {
      void service.refresh();
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [churchId, hasJwt, personId, service, valid, compatible]);

  const totalUnread = counts.notificationCount + counts.pmCount;
  useEffect(() => {
    void setAppBadge(totalUnread);
  }, [totalUnread]);

  return { counts, totalUnread, refresh: () => service.refresh() };
};
