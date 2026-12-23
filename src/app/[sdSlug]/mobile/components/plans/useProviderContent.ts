"use client";
import { useState, useEffect, useMemo } from "react";
import { getProvider, navigateToPath, type Instructions, type InstructionItem } from "@churchapps/content-providers";
import { ApiHelper, Locale } from "@churchapps/apphelper";

// Index paths go stale when the provider edits content; relatedId doesn't.
function findByRelatedId(items: InstructionItem[], relatedId: string): InstructionItem | null {
  for (const item of items) {
    if (item.relatedId === relatedId || item.id === relatedId) return item;
    if (item.children) {
      const found = findByRelatedId(item.children, relatedId);
      if (found) return found;
    }
  }
  return null;
}

export interface ProviderContentChild {
  id?: string;
  label?: string;
  description?: string;
  seconds?: number;
  downloadUrl?: string;
  thumbnailUrl?: string;
  mediaType?: "video" | "image" | "audio";
}

export interface ProviderContent {
  url?: string;
  mediaType?: "video" | "image" | "audio" | "text" | "iframe";
  description?: string;
  label?: string;
  children?: ProviderContentChild[];
}

export interface UseProviderContentResult {
  content: ProviderContent | null;
  loading: boolean;
  error: string | null;
}

export interface UseProviderContentParams {
  providerId?: string;
  providerPath?: string;
  providerContentPath?: string;
  /** Stable content id; preferred over the index-based providerContentPath */
  relatedId?: string;
  fallbackUrl?: string;
  ministryId?: string;
}

// Fallback media-type detection for URLs whose source didn't supply an explicit type.
function detectMediaType(url: string): "video" | "image" | "audio" | "iframe" {
  const lowerUrl = url.toLowerCase();
  const audioExtensions = [".mp3", ".m4a", ".aac", ".wav", ".flac", ".oga"];
  const videoExtensions = [".mp4", ".webm", ".ogg", ".m3u8", ".mov", ".avi"];
  const imageExtensions = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp"];

  if (audioExtensions.some(ext => lowerUrl.includes(ext))) return "audio";
  if (videoExtensions.some(ext => lowerUrl.includes(ext))) return "video";
  if (imageExtensions.some(ext => lowerUrl.includes(ext))) return "image";
  if (lowerUrl.includes("/embed/")) return "iframe";
  return "image";
}

export function useProviderContent(params: UseProviderContentParams): UseProviderContentResult {
  const { providerId, providerPath, providerContentPath, relatedId, fallbackUrl, ministryId } = params;
  const [content, setContent] = useState<ProviderContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasFallback = useMemo(() => !!fallbackUrl, [fallbackUrl]);

  useEffect(() => {
    if (fallbackUrl) {
      setContent({ url: fallbackUrl, mediaType: detectMediaType(fallbackUrl) });
      setLoading(false);
      setError(null);
      return;
    }

    if (!providerId || !providerPath || !providerContentPath) {
      setContent(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchContent = async () => {
      setLoading(true);
      setError(null);

      try {
        const provider = getProvider(providerId);
        if (!provider) {
          setError(Locale.label("mobile.plans.providerNotFound").replace("{}", providerId));
          setLoading(false);
          return;
        }

        let instructions: Instructions | null = null;

        // Try client-side first (for providers that don't require auth)
        if (!provider.requiresAuth && provider.capabilities.instructions && provider.getInstructions) {
          try {
            instructions = await provider.getInstructions(providerPath);
          } catch (clientError) {
            console.warn("Client-side provider fetch failed:", clientError);
          }
        }

        // Fall back to API proxy for authenticated providers
        if (!instructions) {
          try {
            instructions = await ApiHelper.post(
              "/providerProxy/getInstructions",
              { ministryId, providerId, path: providerPath },
              "DoingApi"
            );
          } catch (proxyError) {
            console.warn("API proxy failed:", proxyError);
          }
        }

        if (cancelled) return;
        if (!instructions) {
          setError(Locale.label("mobile.plans.providerLoadFailed"));
          setLoading(false);
          return;
        }

        const item = (relatedId && findByRelatedId(instructions.items || [], relatedId))
          || navigateToPath(instructions, providerContentPath);

        if (item) {
          let downloadUrl = item.downloadUrl;
          const isSection = item.itemType === "section";

          if (!isSection && !downloadUrl && item.children && item.children.length > 0) {
            const childWithUrl = item.children.find(child => child.downloadUrl);
            if (childWithUrl) downloadUrl = childWithUrl.downloadUrl;
          }

          if (downloadUrl && !isSection) {
            setContent({
              url: downloadUrl,
              mediaType: item.mediaType ?? detectMediaType(downloadUrl),
              description: item.content,
              label: item.label
            });
          } else if (item.children && item.children.length > 0) {
            const children: ProviderContentChild[] = item.children.map(child => {
              let childDownloadUrl = child.downloadUrl;
              let childThumbnail = child.thumbnail;
              let childMediaType = child.mediaType;
              if (!childDownloadUrl && child.children && child.children.length > 0) {
                const grandchildWithUrl = child.children.find(gc => gc.downloadUrl);
                if (grandchildWithUrl) {
                  childDownloadUrl = grandchildWithUrl.downloadUrl;
                  childThumbnail = childThumbnail || grandchildWithUrl.thumbnail;
                  childMediaType = childMediaType ?? grandchildWithUrl.mediaType;
                }
              }
              return {
                id: child.relatedId || child.id,
                label: child.label,
                description: child.content,
                seconds: child.seconds,
                downloadUrl: childDownloadUrl,
                thumbnailUrl: childThumbnail,
                mediaType: childMediaType
              };
            });
            setContent({ description: item.content, label: item.label, children });
          } else {
            setContent({ description: item.content, label: item.label, mediaType: "text" });
          }
        } else {
          setError(Locale.label("mobile.plans.contentNotFound"));
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Error fetching provider content:", err);
        setError(err instanceof Error ? err.message : Locale.label("mobile.plans.contentLoadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchContent();
    return () => { cancelled = true; };
  }, [providerId, providerPath, providerContentPath, relatedId, fallbackUrl, hasFallback, ministryId]);

  return { content, loading, error };
}
