import type { SermonInterface } from "@churchapps/helpers";
import { fetchCached, type ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { PageInterface } from "@/helpers/interfaces";
import { jsonLdScript } from "./jsonLd";
import { sermonMetadata } from "./SermonJsonLd";
import { containsElementType } from "./pageElements";

interface Props { config: ConfigurationInterface; pageData?: PageInterface; sdSlug: string; sermonsPage?: boolean; }

const MAX_SERMONS = 25;

export async function SermonVideoJsonLd({ config, pageData, sdSlug, sermonsPage }: Props) {
  try {
    const church = config.church;
    if (!church?.id) return null;
    if (!sermonsPage && !containsElementType(pageData?.sections, "sermons")) return null;

    const sermons = await fetchCached<SermonInterface[]>("/sermons/public/" + church.id, "ContentApi", sdSlug);
    if (!Array.isArray(sermons) || sermons.length === 0) return null;

    const data = sermons
      .filter((s) => s?.title)
      .slice(0, MAX_SERMONS)
      .map(sermon => sermonMetadata(church, sermon, "listing"))
      .filter(Boolean);
    return jsonLdScript(data);
  } catch {
    return null;
  }
}
