"use client";

import { useCallback, useContext } from "react";
import { useCookies } from "react-cookie";
import { useQueryClient } from "@tanstack/react-query";
import UserContext from "@/context/UserContext";
import { clearAppBadge } from "@/helpers";
import { clearSession } from "./hydrateUserSession";

/** Forgets the signed-in person on this device. Works offline. */
export function useSignOut(): () => Promise<void> {
  const context = useContext(UserContext);
  const queryClient = useQueryClient();
  const [, , removeCookie] = useCookies(["jwt", "email", "name", "lastChurchId"]);

  return useCallback(async () => {
    void clearAppBadge();
    removeCookie("jwt", { path: "/" });
    removeCookie("email", { path: "/" });
    removeCookie("name", { path: "/" });
    removeCookie("lastChurchId", { path: "/" });

    await clearSession(context, queryClient);
  }, [context, queryClient, removeCookie]);
}
