type Params = Promise<{ sdSlug: string; day: string; language: string }>;

// The Bible votd.org carries for each language. English is not here: it comes from ChurchApps' own Bible service.
const TRANSLATIONS: Record<string, string> = {
  da: "det",
  de: "l12",
  es: "vbl",
  fr: "lsg",
  it: "riv",
  ko: "krv",
  nl: "nbg",
  no: "dnb",
  pt: "blj",
  ru: "syn",
  sv: "sfb",
  zh: "cbs"
};

// One day's verse from votd.org's yearly file for a language. votd.org sends no CORS header,
// so the app can't read the file directly, and this sends only the verse it needs.
export async function GET(_req: Request, { params }: { params: Params }) {
  const { day, language } = await params;
  const n = parseInt(day, 10);
  if (!/^\d+$/.test(day) || n < 1 || n > 366 || !Object.hasOwn(TRANSLATIONS, language)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const res = await fetch(`https://votd.org/v2/verses/${language}/${TRANSLATIONS[language]}.json`, { next: { revalidate: 86400 } });
    if (!res.ok) return new Response("Bad gateway", { status: 502 });
    const verse = (await res.json())?.verses?.[n];
    if (!verse?.text || !verse.reference) return new Response("Bad gateway", { status: 502 });
    return Response.json({ text: verse.text, reference: verse.reference }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
}
