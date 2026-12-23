"use client";

import { setChurchRegion } from "@/helpers/dateLocale";

// Applies the church's region setting to DateHelper before any child renders a date.
export function ChurchDateLocale({ region, children }: { region?: string; children: React.ReactNode }) {
  setChurchRegion(region);
  return <>{children}</>;
}
