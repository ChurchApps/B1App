"use client";

import { DateHelper } from "@churchapps/helpers";
import { Locale } from "@churchapps/apphelper";
import { dateLocale } from "@/helpers/dateLocale";

// Server components render once, in English, for every visitor. These render in the browser too, so text placed on a
// server page still follows the visitor's language.

export function Label({ k, value }: { k: string; value?: string }) {
  const text = Locale.label(k);
  return <>{value === undefined ? text : text.replace("{}", () => value)}</>;
}

/** text: the date as the page formatted it in the church's region; it only changes for a visitor who reads another language. */
export function DateText({ value, text, region }: { value?: string | Date; text: string; region?: string }) {
  const locale = dateLocale(region);
  if (!text || !value || locale === DateHelper.normalizeLocale(region)) return <>{text}</>;
  // The server formats in UTC; the same day must show here.
  return <>{new Date(value).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}</>;
}
