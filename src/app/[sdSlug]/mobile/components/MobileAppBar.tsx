"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Avatar, Badge, Box, IconButton, Stack, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ChurchIcon from "@mui/icons-material/Church";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import { type LinkInterface } from "@churchapps/helpers";
import { Locale, PersonHelper } from "@churchapps/apphelper";
import UserContext from "@/context/UserContext";
import { mobileTheme, mobileSlugFromPath, linkTypeToRoute, onBackgroundVars } from "./mobileTheme";
import { useMobileThemeMode } from "./MobileThemeProvider";
import { getInitials, navigateBack } from "./util";
import { NotificationBellMenu } from "./NotificationBellMenu";
import { TextLink } from "./kit";
import { useRealtimeNotifications } from "../hooks/useRealtimeNotifications";

const tc = mobileTheme.colors;

// Links the desktop header (md+) shows; the phone tab bar shows MAX_LINK_TABS.
export const MAX_HEADER_LINKS = 5;

// Internal church links that get a slot in the phone tab bar / desktop header nav. Built-in screens
// keep priority; page links only fill slots left over (conference churches are all pages).
export const navLinks = (links: LinkInterface[], max: number) => links
  .filter((l) => l.linkType !== "separator" && l.linkType !== "url" && l.linkType !== "votd")
  .map((l) => ({ link: l, route: linkTypeToRoute(l.linkType, l.linkData, l.text, l.url, l.id) }))
  .filter((t): t is { link: LinkInterface; route: string } => !!t.route && !t.route.startsWith("http"))
  .sort((a, b) => Number(a.link.linkType === "page") - Number(b.link.linkType === "page"))
  .slice(0, max);

export const routeSlug = (route: string) => route.split("?")[0].split("/").filter(Boolean).pop() || "";

// Built-in tabs can carry a compact, church-localized label in otherwise unused linkData.
// Page links keep their original page ID. More and accessible names always retain full text.
export const navLabel = (link: LinkInterface) =>
  (link.linkType !== "page" && link.linkData?.startsWith("tab:") && link.linkData.slice(4).trim()) || link.text || "";

// Every page or folder of the same type shares a slug. Match the target ID too.
export const isRouteActive = (route: string, slug: string, params: URLSearchParams | null) => {
  if (routeSlug(route) !== slug) return false;
  return (slug !== "page" && slug !== "folder") || new URLSearchParams(route.split("?")[1] || "").get("id") === params?.get("id");
};

interface HeaderProps {
  churchName?: string;
  rootRoutes: string[];
  links: LinkInterface[];
  onAvatarClick: () => void;
}

export const MobileHeaders = ({ churchName, rootRoutes, links, onAvatarClick }: HeaderProps) => {
  const userContext = React.useContext(UserContext);
  const { counts, totalUnread, refresh } = useRealtimeNotifications(userContext);
  const [anchorEl, setAnchorEl] = React.useState<HTMLButtonElement | null>(null);
  const signedIn = !!userContext?.user?.firstName;
  const initials = getInitials({ name: { first: userContext?.user?.firstName, last: userContext?.user?.lastName } });
  const photoUrl = userContext?.person?.photo ? PersonHelper.getPhotoUrl(userContext.person) : undefined;

  const actions = (onHeader = false) => signedIn && (
    <Stack direction="row" alignItems="center" spacing={0.5}>
      <IconButton
        onClick={(event) => {
          setAnchorEl(event.currentTarget);
          void refresh();
        }}
        aria-label={Locale.label("mobile.components.notificationsAndMessages")}
        sx={{ width: 44, height: 44, borderRadius: "8px", color: onHeader ? "rgba(255,255,255,0.85)" : tc.textSecondary }}
      >
        <Badge
          badgeContent={totalUnread}
          max={99}
          color="error"
          overlap="circular"
          invisible={totalUnread === 0}
          sx={{ "& .MuiBadge-badge": { fontSize: 10, height: 16, minWidth: 16, px: "4px", fontWeight: 700, bgcolor: onHeader ? "#fff" : tc.primary, color: onHeader ? tc.header : tc.onPrimary } }}
        >
          <NotificationsNoneIcon sx={{ fontSize: 22 }} />
        </Badge>
      </IconButton>
      <IconButton onClick={onAvatarClick} aria-label={Locale.label("mobile.components.profile")} sx={{ width: 44, height: 44, borderRadius: "8px" }}>
        <Avatar
          src={photoUrl}
          variant="rounded"
          sx={{
            width: 32,
            height: 32,
            borderRadius: "10px",
            bgcolor: onHeader ? "rgba(255,255,255,0.18)" : tc.primary,
            color: onHeader ? "#fff" : tc.onPrimary,
            fontSize: 13,
            fontWeight: 600
          }}
        >
          {initials}
        </Avatar>
      </IconButton>
    </Stack>
  );

  return (
    <>
      <MobileAppBar churchName={churchName} rootRoutes={rootRoutes} actions={actions()} />
      <MobileTopHeader churchName={churchName} links={links} actions={actions(true)} />
      {signedIn && <NotificationBellMenu anchorEl={anchorEl} counts={counts} onClose={() => setAnchorEl(null)} />}
    </>
  );
};

export const BrandMark = ({ churchName, onHeader }: { churchName?: string; onHeader?: boolean }) => {
  const { logos } = useMobileThemeMode();
  const logo = onHeader ? logos.header : logos.bar;
  return (
    <Box component={Link} href="/mobile/dashboard" aria-label={logo ? churchName : undefined} sx={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, textDecoration: "none", color: onHeader ? "#fff" : tc.text }}>
      {logo
        ? <Box component="img" src={logo.src} alt="" sx={{ height: 32, maxWidth: 180, objectFit: "contain", objectPosition: "left center", display: "block", boxSizing: "border-box", ...(logo.chip && { bgcolor: logo.chip, borderRadius: "6px", p: "3px 8px" }) }} />
        : (
          <>
            <Box sx={{ width: 30, height: 30, flex: "none", borderRadius: "8px", display: "grid", placeItems: "center", bgcolor: onHeader ? "rgba(255,255,255,0.16)" : tc.primary, color: onHeader ? "#fff" : tc.onPrimary }}>
              <ChurchIcon sx={{ fontSize: 18 }} />
            </Box>
            <Typography noWrap sx={{ fontSize: onHeader ? 16 : 15, fontWeight: 600, color: "inherit" }}>{churchName}</Typography>
          </>
        )}
    </Box>
  );
};

// Phone app bar: back on sub-screens, church mark on root screens; the page itself owns the title.
export const useIsRootScreen = (rootRoutes: string[]) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const parts = (pathname || "").split("/").filter(Boolean);
  const isDetail = parts.length > parts.indexOf("mobile") + 2;
  const slug = mobileSlugFromPath(pathname) || "dashboard";
  return !isDetail && rootRoutes.some((r) => isRouteActive(r, slug, searchParams));
};

// Desktop has no app bar, so sub-screens get a quiet back verb above the content; record slices bring their own.
export const DesktopBack = ({ rootRoutes }: { rootRoutes: string[] }) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isRoot = useIsRootScreen(rootRoutes);
  if (isRoot || searchParams?.get("view")) return null;
  return (
    <Box sx={{ ...onBackgroundVars, display: { xs: "none", md: "block" }, mb: "16px" }}>
      <TextLink onClick={() => navigateBack(router, "/mobile/dashboard")}><ArrowBackIcon sx={{ fontSize: 18 }} />{Locale.label("mobile.components.back")}</TextLink>
    </Box>
  );
};

const MobileAppBar = ({ churchName, rootRoutes, actions }: { churchName?: string; rootRoutes: string[]; actions: React.ReactNode }) => {
  const router = useRouter();
  const isRoot = useIsRootScreen(rootRoutes);

  return (
    <Box
      component="header"
      sx={{
        ...onBackgroundVars,
        display: { xs: "block", md: "none" },
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bgcolor: tc.background,
        color: tc.text,
        pt: mobileTheme.safe.top,
        zIndex: (theme) => theme.zIndex.appBar
      }}
    >
      <Box sx={{ height: mobileTheme.headerHeight, display: "flex", alignItems: "center", gap: "4px", pl: "8px", pr: "6px" }}>
        {isRoot
          ? <Box sx={{ pl: "8px", minWidth: 0, flex: 1, display: "flex" }}><BrandMark churchName={churchName} /></Box>
          : (
            <>
              <IconButton
                onClick={() => navigateBack(router, "/mobile/dashboard")}
                aria-label={Locale.label("mobile.components.backToDashboard")}
                sx={{ width: 44, height: 44, borderRadius: "8px", color: tc.textSecondary }}
              >
                <ArrowBackIcon />
              </IconButton>
              <Box sx={{ flex: 1 }} />
            </>
          )}
        {actions}
      </Box>
    </Box>
  );
};

// Desktop header (md+): church-colored bar carrying the main nav, like B1Admin's header.
const MobileTopHeader = ({ churchName, links, actions }: { churchName?: string; links: LinkInterface[]; actions: React.ReactNode }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const slug = mobileSlugFromPath(pathname) || "dashboard";
  const items = [
    { key: "home", title: undefined, href: "/mobile/dashboard", label: Locale.label("mobile.components.home"), active: slug === "dashboard" },
    ...navLinks(links, MAX_HEADER_LINKS).map(({ link, route }) => ({ key: link.id || route, href: route, label: navLabel(link), title: link.text, active: isRouteActive(route, slug, searchParams) })),
    { key: "more", title: undefined, href: "/mobile/more", label: Locale.label("mobile.components.more"), active: slug === "more" }
  ];

  // Keep overflow links measurable but out of the focus order. More lists all visible links.
  const nav = React.useRef<HTMLElement>(null);
  const [visible, setVisible] = React.useState(MAX_HEADER_LINKS);
  React.useLayoutEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const nodes = Array.from(bar.children);
    const measure = () => {
      if (!bar.clientWidth) return;
      const widths = nodes.map(node => node.getBoundingClientRect().width);
      const gap = parseFloat(getComputedStyle(bar).columnGap);
      let free = bar.clientWidth - widths[0] - widths[widths.length - 1] - gap;
      let count = 0;
      for (const width of widths.slice(1, -1)) {
        free -= width + gap;
        if (free < 0) break;
        count++;
      }
      setVisible(count);
    };
    measure();
    const observer = new ResizeObserver(measure);
    [bar, ...nodes].forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [links]);

  return (
    <Box
      component="header"
      sx={{
        display: { xs: "none", md: "flex" },
        position: "sticky",
        top: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        height: 60,
        alignItems: "center",
        gap: "6px",
        px: "20px",
        bgcolor: tc.header,
        color: "#fff"
      }}
    >
      <Box sx={{ flex: "0 0 auto", maxWidth: "22%", overflow: "hidden" }}>
        <BrandMark churchName={churchName} onHeader />
      </Box>
      <Box component="nav" ref={nav} aria-label={Locale.label("mobile.components.navigation")} sx={{ display: "flex", flex: 1, gap: "2px", ml: "24px", minWidth: 0, position: "relative", overflowX: "auto" }}>
        {items.map((i, index) => (
          <Box
            key={i.key}
            component={Link}
            href={i.href}
            title={i.title}
            aria-label={i.title}
            aria-current={i.active ? "page" : undefined}
            sx={{
              flex: "none",
              ...(index > visible && index < items.length - 1 && { position: "fixed", left: 0, top: 0, visibility: "hidden" }),
              height: 36,
              px: "12px",
              borderRadius: "6px",
              display: "inline-flex",
              alignItems: "center",
              fontSize: 14.5,
              fontWeight: 500,
              whiteSpace: "nowrap",
              textDecoration: "none",
              color: i.active ? "#fff" : "rgba(255,255,255,0.82)",
              bgcolor: i.active ? "rgba(255,255,255,0.14)" : "transparent",
              "&:hover": { bgcolor: "rgba(255,255,255,0.10)", color: "#fff" }
            }}
          >
            {i.label}
          </Box>
        ))}
      </Box>
      {actions}
    </Box>
  );
};
