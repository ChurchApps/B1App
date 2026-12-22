import sources from "../../../helpers/votdSources.json" with { type: "json" };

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

  // Leave room for both sources within the client's ten-second timeout.
  for (const source of sources) {
    try {
      const res = await fetch(`${source}/verses/${language}/${TRANSLATIONS[language]}.json`, {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(4000)
      });
      if (!res.ok) continue;
      const verse = (await res.json())?.verses?.[n];
      if (typeof verse?.text !== "string" || !verse.text.trim() || typeof verse.reference !== "string" || !verse.reference.trim()) continue;
      return Response.json({ text: verse.text, reference: verse.reference }, { headers: { "Cache-Control": "public, max-age=86400" } });
    } catch {
      // A timeout, network error or malformed file leaves the next source available.
    }
  }
  return new Response("Bad gateway", { status: 502 });
}
