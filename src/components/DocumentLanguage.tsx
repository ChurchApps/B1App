"use client";

import { useEffect } from "react";

// The root layout can't tell which church it is rendering, so it says "en" and the church's own language is set here.
// lang: a BCP 47 tag, e.g. the church's region setting ("es-MX").
export function DocumentLanguage({ lang }: { lang?: string }): null {
  useEffect(() => { document.documentElement.lang = lang || "en"; }, [lang]);
  return null;
}
