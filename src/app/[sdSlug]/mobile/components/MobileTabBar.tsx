"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Box, Icon, Typography } from "@mui/material";
import { type LinkInterface } from "@churchapps/helpers";
import { Locale } from "@churchapps/apphelper";
import { mobileTheme, linkTypeToIcon, mobileSlugFromPath } from "./mobileTheme";
import { isRouteActive, navLabel, navLinks } from "./MobileAppBar";

export const MAX_LINK_TABS = 3;

export const MobileTabBar = ({ links }: { links: LinkInterface[] }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const slug = mobileSlugFromPath(pathname) || "dashboard";
  const tc = mobileTheme.colors;

  const tabs = [
    { key: "home", title: undefined, href: "/mobile/dashboard", icon: "home", label: Locale.label("mobile.components.home"), active: slug === "dashboard" },
    ...navLinks(links, MAX_LINK_TABS).map(({ link, route }) => ({ key: link.id || route, href: route, icon: linkTypeToIcon(link.linkType, link.icon), label: navLabel(link), title: link.text, active: isRouteActive(route, slug, searchParams) })),
    { key: "more", title: undefined, href: "/mobile/more", icon: "more_horiz", label: Locale.label("mobile.components.more"), active: slug === "more" }
  ];

  return (
    <Box
      component="nav"
      aria-label={Locale.label("mobile.components.navigation")}
      sx={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        display: { xs: "flex", md: "none" },
        alignItems: "stretch",
        bgcolor: tc.surface,
        borderTop: `1px solid ${tc.border}`,
        pt: "6px",
        px: "4px",
        pb: `calc(8px + ${mobileTheme.safe.bottom})`,
        boxSizing: "border-box",
        height: `calc(${mobileTheme.tabBarHeight}px + ${mobileTheme.safe.bottom})`,
        zIndex: (theme) => theme.zIndex.appBar
      }}
    >
      {tabs.map((t) => (
        <Box
          key={t.key}
          component={Link}
          href={t.href}
          aria-label={t.title}
          title={t.title}
          aria-current={t.active ? "page" : undefined}
          sx={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "4px",
            textDecoration: "none",
            color: t.active ? tc.text : tc.textSecondary
          }}
        >
          <Box sx={{ width: 56, height: 30, borderRadius: 999, display: "grid", placeItems: "center", color: t.active ? tc.onPrimary : "inherit", bgcolor: t.active ? tc.primary : "transparent" }}>
            <Icon sx={{ fontSize: 22 }}>{t.icon}</Icon>
          </Box>
          {/* Every tab keeps room for two lines, so the icons stay level and the bar keeps its height. */}
          <Box sx={{ height: 28, maxWidth: "100%", display: "flex", alignItems: "center" }}>
            <Typography sx={{ fontSize: 13, fontWeight: t.active ? 650 : 500, lineHeight: "14px", color: "inherit", width: "100%", textAlign: "center", overflow: "hidden", overflowWrap: "anywhere", hyphens: "auto", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
              {t.label}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
};
