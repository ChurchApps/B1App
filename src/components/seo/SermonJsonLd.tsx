import React from "react";
import type { ChurchInterface, SermonInterface } from "@churchapps/helpers";
import { getSermonEmbed } from "@/helpers/sermonEmbed";
import { sermonAudioUrl } from "@/app/[sdSlug]/mobile/components/sermonAudio";

interface Props { church: ChurchInterface; sermon: SermonInterface; }

export function SermonJsonLd({ church, sermon }: Props) {
  if (!sermon?.title) return null;
  const { embedUrl, contentUrl } = getSermonEmbed(sermon);
  // A sermon with no video is described by its audio file, or not at all: a VideoObject needs a video.
  const audioUrl = embedUrl || contentUrl ? null : sermonAudioUrl(sermon);
  if (!embedUrl && !contentUrl && !audioUrl) return null;

  const media: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": audioUrl ? "AudioObject" : "VideoObject",
    name: sermon.title,
    publisher: { "@type": "Organization", name: church.name }
  };
  if (sermon.description) media.description = sermon.description;
  if (sermon.thumbnail) media.thumbnailUrl = sermon.thumbnail;
  if (sermon.publishDate) {
    const d = new Date(sermon.publishDate);
    if (!isNaN(d.getTime())) media.uploadDate = d.toISOString();
  }
  if (embedUrl) media.embedUrl = embedUrl;
  if (contentUrl || audioUrl) media.contentUrl = contentUrl || audioUrl;
  if (typeof sermon.duration === "number" && sermon.duration > 0) media.duration = "PT" + Math.round(sermon.duration) + "S";

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(media).replace(/</g, "\\u003c") }} />;
}
