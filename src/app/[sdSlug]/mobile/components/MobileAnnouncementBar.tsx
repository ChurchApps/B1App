"use client";

import React, { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Box } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import { AnnouncementBanner, parseAnnouncementConfig } from "@churchapps/apphelper/website";
import type { LinkInterface } from "@churchapps/helpers";
import { linkTypeToRoute } from "./mobileTheme";

interface Props {
  raw?: string;
  navLinks?: LinkInterface[];
}

// Keeps the banner's link inside the app: "/food" opens the Food page screen (with the tab's title)
// instead of loading the website over the app. Other sites' links are left as they are.
export const mobileAnnouncementHref = (linkUrl: string, navLinks: LinkInterface[] = []): string => {
  const url = linkUrl.trim();
  if (!url.startsWith("/") || url.startsWith("//") || url.startsWith("/mobile")) return url;
  const path = url.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const tab = navLinks.find((l) => l.linkType === "page" && (l.url || l.linkData || "").replace(/\/+$/, "") === path);
  if (tab) return linkTypeToRoute(tab.linkType, tab.linkData, tab.text, tab.url, tab.id) || url;
  return `/mobile/page?id=${encodeURIComponent(url)}`;
};

// App pages do not load the website's pages.css, so the scroll variant's rules are repeated here.
const scrollKeyframes = keyframes`from { transform: translateX(0); } to { transform: translateX(-50%); }`;
const pausedTrack = { animationPlayState: "paused" };

// The website's Announcement Bar (B1 Admin > Site > Appearance), shown above Welcome on the app's Home screen.
export const MobileAnnouncementBar = ({ raw, navLinks }: Props) => {
  const router = useRouter();
  const config = useMemo(() => {
    const parsed = parseAnnouncementConfig(raw ?? null);
    if (!parsed?.linkUrl) return parsed;
    return { ...parsed, linkUrl: mobileAnnouncementHref(parsed.linkUrl, navLinks) };
  }, [raw, navLinks]);

  if (!config) return null;

  const onClick = (e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a.announcement-banner__link");
    const href = link?.getAttribute("href");
    if (!href?.startsWith("/mobile")) return;
    e.preventDefault();
    router.push(href);
  };

  return (
    <Box
      data-testid="home-announcement-bar"
      onClick={onClick}
      sx={{
        mb: 2,
        "&:empty": { display: "none" },
        "& .announcement-banner": { position: "relative", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: "12px", rowGap: "4px", p: "12px 44px 12px 16px", borderRadius: "10px", textAlign: "center", boxSizing: "border-box", fontSize: 15, lineHeight: 1.35 },
        "& .announcement-banner__text": { fontWeight: 500 },
        "& .announcement-banner__link": { textDecoration: "underline", fontWeight: 600 },
        "& .announcement-banner__close": { position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", background: "none", border: 0, fontSize: 24, lineHeight: 1, cursor: "pointer", p: "4px 8px", opacity: 0.85 },
        "& .announcement-banner--scroll": { flexWrap: "nowrap", justifyContent: "flex-start" },
        "& .announcement-banner__viewport": { flex: "1 1 auto", minWidth: 0, overflow: "hidden", containerType: "inline-size" },
        "& .announcement-banner__track": { display: "flex", width: "max-content", animation: `${scrollKeyframes} 20s linear infinite` },
        "& .announcement-banner__item": { flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "12px", minWidth: "100cqi", pr: "44px", boxSizing: "border-box", whiteSpace: "nowrap" },
        "& .announcement-banner--scroll .announcement-banner__link": { whiteSpace: "nowrap" },
        "& .announcement-banner--scroll:hover .announcement-banner__track": pausedTrack,
        "& .announcement-banner--scroll:focus-within .announcement-banner__track": pausedTrack,
        "& .announcement-banner--scroll:active .announcement-banner__track": pausedTrack,
        "@media (prefers-reduced-motion: reduce)": {
          "& .announcement-banner--scroll": { flexWrap: "wrap", justifyContent: "center" },
          "& .announcement-banner__viewport": { overflow: "visible" },
          "& .announcement-banner__track": { animation: "none", width: "auto", flexWrap: "wrap", justifyContent: "center" },
          "& .announcement-banner__item": { flex: "1 1 auto", minWidth: 0, pr: 0, whiteSpace: "normal", flexWrap: "wrap" },
          "& .announcement-banner--scroll .announcement-banner__link": { whiteSpace: "normal" },
          "& .announcement-banner__item[aria-hidden=\"true\"]": { display: "none" }
        }
      }}
    >
      <AnnouncementBanner config={config} />
    </Box>
  );
};
