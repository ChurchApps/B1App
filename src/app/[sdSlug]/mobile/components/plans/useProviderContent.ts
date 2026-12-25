"use client";
import { useState, useEffect } from "react";
import { getProvider, navigateToPath, type Instructions, type InstructionItem } from "@churchapps/content-providers";
import { EnvironmentHelper, type ExternalVenueRefInterface } from "@/helpers";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { instructionContent, providerMediaType, type ProviderContent } from "./providerContent";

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

export interface ProviderContentProps {
  providerId?: string;
  providerPath?: string;
  providerContentPath?: string;
  externalRef?: ExternalVenueRefInterface | null;
  downloadUrl?: string;
  ministryId?: string;
}

export function useProviderContent(props: ProviderContentProps, kind: "action" | "section", relatedId: string) {
  const { providerId, providerPath, providerContentPath, ministryId, externalRef } = props;
  const hasProvider = providerId && providerPath && providerContentPath;
  const fallbackUrl = kind === "action" || hasProvider ? props.downloadUrl : undefined;
  const externalPath = externalRef ? `external/${externalRef.externalProviderId}/` : "";
  const legacyIframeUrl = hasProvider || fallbackUrl ? null : `${EnvironmentHelper.LessonsUrl}/embed/${externalPath}${kind}/${relatedId}`;
  const [content, setContent] = useState<ProviderContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fallbackUrl) {
      setContent({ url: fallbackUrl, mediaType: providerMediaType(fallbackUrl) });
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
          return;
        }

        const item = (relatedId && findByRelatedId(instructions.items || [], relatedId))
          || navigateToPath(instructions, providerContentPath);

        if (item) setContent(instructionContent(item));
        else setError(Locale.label("mobile.plans.contentNotFound"));
      } catch (err) {
        if (cancelled) return;
        console.error("Error fetching provider content:", err);
        setError(err instanceof Error ? err.message : Locale.label("mobile.plans.contentLoadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchContent();
    return () => { cancelled = true; };
  }, [providerId, providerPath, providerContentPath, relatedId, fallbackUrl, ministryId]);

  return { content, loading, error, legacyIframeUrl };
}
