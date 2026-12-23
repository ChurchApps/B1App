// The languages apphelper's Locale loads (its list is private); tests/unit/language.test.ts checks none is missing.
export const LABEL_LANGUAGES = [
  "de", "en", "es", "fr", "hi", "hu", "it", "ja", "ko", "nl", "no", "pl", "pt", "ro", "ru", "tl", "zh", "zh-TW"
];

/** The language the app's own labels are in for a browser set to navigatorLanguage. */
export const labelLanguage = (navigatorLanguage?: string): string => {
  const [base, subtag] = (navigatorLanguage || "en").toLowerCase().split("-");
  if (base === "nb" || base === "nn") return "no";
  if (base === "zh" && ["tw", "hk", "mo", "hant"].includes(subtag)) return "zh-TW";
  return LABEL_LANGUAGES.includes(base) ? base : "en";
};
