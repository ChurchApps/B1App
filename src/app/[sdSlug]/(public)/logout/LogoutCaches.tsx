"use client";

import { useEffect } from "react";
import { clearSignedInCaches } from "@/helpers/signedInCaches";

// The website's sign-out shares its session with /mobile, so it clears the same caches.
export function LogoutCaches(): null {
  useEffect(() => { void clearSignedInCaches(); }, []);
  return null;
}
