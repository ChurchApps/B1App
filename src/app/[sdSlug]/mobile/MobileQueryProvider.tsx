"use client";

import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  persistQueryClient,
  type Persister,
  type PersistedClient
} from "@tanstack/react-query-persist-client";
import { MOBILE_QUERY_CACHE_KEY as CACHE_KEY } from "@/helpers/signedInCaches";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";

function createIdbPersister(): Persister {
  return {
    persistClient: async (client: PersistedClient) => {
      await idbSet(CACHE_KEY, client);
    },
    restoreClient: async () => {
      const cached = await idbGet<PersistedClient>(CACHE_KEY);
      return cached ?? undefined;
    },
    removeClient: async () => {
      await idbDel(CACHE_KEY);
    }
  };
}

export async function clearMobileQueryCache(queryClient: QueryClient) {
  queryClient.clear();
  await idbDel(CACHE_KEY);
}

function buildQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // "always": the other modes pause a failed request while offline, which is neither loading nor an error,
        // so screens would report "nothing here" instead of offering to try again. Reconnecting still refetches.
        networkMode: "always",

        staleTime: 60 * 1000,
        gcTime: 24 * 60 * 60 * 1000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: 1
      },
      mutations: { networkMode: "offlineFirst" }
    }
  });
}

export function MobileQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => buildQueryClient());

  useEffect(() => {
    const persister = createIdbPersister();
    const [unsubscribe] = persistQueryClient({
      queryClient,
      persister,
      maxAge: 24 * 60 * 60 * 1000,
      buster: "v1"
    });
    return () => {
      unsubscribe?.();
    };
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
