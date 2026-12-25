"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiHelper } from "@churchapps/apphelper";
import type { LinkInterface, LoginUserChurchInterface } from "@churchapps/helpers";
import { navigationLinks } from "../helpers/navigationLinks";

export function useNavigationLinks(churchId: string | undefined, userChurch?: LoginUserChurchInterface | null) {
  const { data, isLoading } = useChurchLinks(churchId, userChurch?.jwt);
  const links = useMemo(() => navigationLinks(data, userChurch), [data, userChurch]);
  return { ...links, isLoading };
}

export function useChurchLinks(churchId: string | undefined, jwt?: string) {
  return useQuery({
    queryKey: ["links", churchId, jwt ? "auth" : "anon"],
    queryFn: async () => {
      if (!churchId) return [] as LinkInterface[];
      if (jwt) {
        return (await ApiHelper.get(`/links/church/${churchId}/filtered?category=b1Tab`, "ContentApi")) as LinkInterface[];
      }
      return (await ApiHelper.getAnonymous(`/links/church/${churchId}?category=b1Tab`, "ContentApi")) as LinkInterface[];
    },
    enabled: !!churchId
  });
}
