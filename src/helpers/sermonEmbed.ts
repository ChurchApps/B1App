import type { SermonInterface } from "@churchapps/helpers";
import type { StreamingServiceExtendedInterface } from "./interfaces";

type SermonView = "player" | "listing" | "mobile";
type SermonUrls = { embedUrl?: string; contentUrl?: string };

const safeHttpUrl = (url?: string | null) => url && /^https?:\/\//i.test(url) ? url : null;

export function getSermonEmbed(sermon: SermonInterface | null, view: SermonView = "player"): SermonUrls {
  if (!sermon) return {};
  const { videoType, videoData, videoUrl } = sermon;
  const mobile = view === "mobile";

  if (videoType && videoData) {
    switch (videoType) {
      case "youtube": {
        const params = view === "listing" ? "" : `?${mobile ? "autoplay=1&" : ""}rel=0&modestbranding=1`;
        return {
          embedUrl: `https://www.youtube.com/embed/${videoData}${params}`,
          contentUrl: `https://www.youtube.com/watch?v=${videoData}`
        };
      }
      case "youtube_channel":
        return {
          embedUrl: `https://www.youtube.com/embed/live_stream?channel=${videoData}${mobile ? "&autoplay=1" : ""}`,
          contentUrl: `https://www.youtube.com/channel/${videoData}/live`
        };
      case "vimeo":
        return {
          embedUrl: `https://player.vimeo.com/video/${videoData}${mobile ? "?autoplay=1" : ""}`,
          contentUrl: `https://vimeo.com/${videoData}`
        };
      case "facebook": {
        const params = mobile ? "&show_text=0&autoplay=1&allowFullScreen=1" : "";
        return {
          embedUrl: `https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fvideo.php%3Fv%3D${videoData}${params}`,
          contentUrl: `https://www.facebook.com/video.php?v=${videoData}`
        };
      }
    }
  }

  const url = videoType && videoData ? videoData : videoUrl;
  if (!url || (mobile && !safeHttpUrl(url))) return {};
  return { embedUrl: url, contentUrl: url };
}

export const sermonHasVideo = (sermon: SermonInterface | null) => !!getSermonEmbed(sermon, "mobile").embedUrl;

export const sermonAudioUrl = (sermon: SermonInterface | null) => safeHttpUrl(sermon?.audioUrl);

export const sermonDownloadHref = (churchId: string, sermonId: string) =>
  `/api/sermons/download/${encodeURIComponent(churchId)}/${encodeURIComponent(sermonId)}`;

export function getStreamVideoUrl(service: StreamingServiceExtendedInterface, loadedAt: number) {
  const { sermon, localStartTime } = service;
  const url = (sermon && getSermonEmbed(sermon).embedUrl) || service.videoUrl;
  if (!url || !localStartTime) return url;
  const elapsed = Math.floor((loadedAt - localStartTime.getTime()) / 1000);
  if (sermon?.videoType === "youtube") return url + "&start=" + (elapsed > 10 ? elapsed : 1);
  if (sermon?.videoType === "vimeo") return url + "#t=" + (elapsed > 10 ? elapsed + "s" : "0m0s");
  return url;
}
