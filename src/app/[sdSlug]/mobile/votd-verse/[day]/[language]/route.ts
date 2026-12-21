type Params = Promise<{ sdSlug: string; day: string; language: string }>;

// The Bible VotdContent carries for each language. English is not here: it comes from ChurchApps' own Bible service.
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

// Cache the annual VotdContent file on the server and send only the requested verse.
export async function GET(_req: Request, { params }: { params: Params }) {
  const { day, language } = await params;
  const n = parseInt(day, 10);
  if (!/^\d+$/.test(day) || n < 1 || n > 366 || !Object.hasOwn(TRANSLATIONS, language)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const res = await fetch(`https://churchapps.github.io/VotdContent/v2/verses/${language}/${TRANSLATIONS[language]}.json`, { next: { revalidate: 86400 } });
    if (!res.ok) return new Response("Bad gateway", { status: 502 });
    const verse = (await res.json())?.verses?.[n];
    if (!verse?.text || !verse.reference) return new Response("Bad gateway", { status: 502 });
    return Response.json({ text: verse.text, reference: verse.reference }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
}
