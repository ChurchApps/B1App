import type { ChurchInterface, SermonInterface } from "@churchapps/helpers";
import { getSermonEmbed, sermonAudioUrl } from "@/helpers/sermonEmbed";
import { isoDate, jsonLdScript } from "./jsonLd";

interface Props { church: ChurchInterface; sermon: SermonInterface; }

export function sermonMetadata(church: ChurchInterface, sermon: SermonInterface, view: "player" | "listing") {
  const { embedUrl, contentUrl } = getSermonEmbed(sermon, view);
  const hasVideo = !!(embedUrl || contentUrl);
  const audioUrl = !hasVideo && view === "player" ? sermonAudioUrl(sermon) : null;
  const hasPreview = view === "listing" && sermon.thumbnail;
  if (!hasVideo && !audioUrl && !hasPreview) return null;

  return {
    "@context": "https://schema.org",
    "@type": audioUrl ? "AudioObject" : "VideoObject",
    name: sermon.title,
    publisher: { "@type": "Organization", name: church.name },
    description: sermon.description || undefined,
    thumbnailUrl: sermon.thumbnail || undefined,
    uploadDate: isoDate(sermon.publishDate),
    embedUrl,
    contentUrl: contentUrl || audioUrl || undefined,
    duration: typeof sermon.duration === "number" && sermon.duration > 0 ? "PT" + Math.round(sermon.duration) + "S" : undefined
  };
}

export function SermonJsonLd({ church, sermon }: Props) {
  if (!sermon?.title) return null;
  const data = sermonMetadata(church, sermon, "player");
  return data && jsonLdScript(data);
}
