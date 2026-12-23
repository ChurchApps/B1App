"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { clearSignedInCaches } from "@/helpers/signedInCaches";
import { useSignOut } from "../hooks/useSignOut";

export default function MobileLogout(): null {
  const router = useRouter();
  const signOut = useSignOut();

  useEffect(() => {
    void signOut();

    // Clear again on the way out: a request that was in flight at sign-out may have been stored since.
    const t = setTimeout(() => { void clearSignedInCaches().finally(() => router.replace("/mobile")); }, 300);
    return () => clearTimeout(t);
  }, []);

  return null;
}
