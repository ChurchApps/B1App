// The calendar follows the day numbers of ChurchApps' VOTD imagery. Only
// references and verse IDs ship with the app. Fetch passages after hydration.
import calendar from "./dailyReferences.json" with { type: "json" };
import sources from "./votdSources.json" with { type: "json" };

export interface DailyVerse {
  text: string;
  reference: string;
}

export const getDayOfYear = (date: Date = new Date()): number =>
  Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24));

// Past-day lists need only the reference. Opening a day loads that one passage.
export const dailyReference = (date: Date): DailyVerse => ({
  reference: calendar[getDayOfYear(date) - 1][0],
  text: ""
});

// The World English Bible has several editions. Use the exact hosted source key.
const web = "9879dbb7cfe39e4d-01";

// VotdContent's plain picture for the day, with no verse printed on it.
export const dailyPictureUrls = (date: Date = new Date()) => sources.map(source => `${source}/images/${getDayOfYear(date)}/hd.webp`);

// The day's passage from a Bible in the member's language, or null when VotdContent has none.
const loadTranslatedVerse = async (date: Date, language: string): Promise<DailyVerse | null> => {
  try {
    const response = await fetch(`/mobile/votd-verse/${getDayOfYear(date)}/${language}`, { signal: AbortSignal.timeout(10000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
};

export const loadDailyVerse = async (date: Date = new Date(), language = "en"): Promise<DailyVerse> => {
  const primary = language.toLowerCase().split("-")[0].replace(/^n[bn]$/, "no");
  const translated = primary === "en" ? null : await loadTranslatedVerse(date, primary);
  if (translated) return translated;
  const fallback = dailyReference(date);
  const [, start, end = start] = calendar[getDayOfYear(date) - 1];
  const origin = process.env.NEXT_PUBLIC_STAGE === "selfhost" ? "/api" : "https://api.churchapps.org";
  try {
    const response = await fetch(`${origin}/content/bibles/${web}/verses/${start}-${end}`, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return fallback;
    const rows = await response.json();
    const keys = start === end ? [start] : [start, end];
    if (!Array.isArray(rows) || rows.length !== keys.length) return fallback;
    const content = keys.map(key => rows.find(row => row?.verseKey === key)?.content);
    if (!content.every(text => typeof text === "string" && text.trim())) return fallback;
    return { reference: `${fallback.reference} (WEB)`, text: content.map(text => text.trim()).join(" ") };
  } catch {
    // Preserve the correct date, reference and hosted picture while offline.
    return fallback;
  }
};
