"use client";

import React, { useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Box } from "@mui/material";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { DesktopBack, MobileHeaders, navLinks } from "./MobileAppBar";
import { MAX_LINK_TABS, MobileTabBar } from "./MobileTabBar";
import { WebPushEnrollmentSync } from "./WebPushEnrollmentSync";
import { ChatNotificationBridge } from "./ChatNotificationBridge";
import { mobileTheme } from "./mobileTheme";
import { MobileThemeProvider } from "./MobileThemeProvider";
import { useNavigationLinks } from "../hooks/useConfig";

interface Props {
  config: ConfigurationInterface;
  children: React.ReactNode;
}

export const MobileShell = (props: Props) => (
  <MobileThemeProvider config={props.config}>
    <MobileShellInner {...props} />
  </MobileThemeProvider>
);

const MobileShellInner = ({ config, children }: Props) => {
  const context = useContext(UserContext);
  const router = useRouter();

  const jwt = context?.userChurch?.jwt;
  const { topLevel: links } = useNavigationLinks(config?.church?.id, context?.userChurch);
  const rootRoutes = useMemo(() => ["/mobile/dashboard", "/mobile/more", ...navLinks(links, MAX_LINK_TABS).map((t) => t.route)], [links]);
  const goProfile = () => router.push("/mobile/profileEdit");

  return (
    <Box className="mobileAppRoot" sx={{ minHeight: "100vh", maxWidth: "100%", overflowX: "clip", bgcolor: mobileTheme.colors.background, color: mobileTheme.colors.text }}>
      <WebPushEnrollmentSync />
      {jwt && <ChatNotificationBridge personId={context?.person?.id} churchId={context?.userChurch?.church?.id} />}

      <MobileHeaders churchName={config?.church?.name} rootRoutes={rootRoutes} links={links} onAvatarClick={goProfile} />

      <Box component="main" sx={{
        pt: { xs: `calc(${mobileTheme.headerHeight}px + ${mobileTheme.safe.top})`, md: "28px" },
        pb: { xs: `calc(${mobileTheme.tabBarHeight + 20}px + ${mobileTheme.safe.bottom})`, md: "48px" },
        px: { xs: 0, md: "32px" },
        maxWidth: { md: mobileTheme.contentMaxWidth },
        mx: "auto",
        width: "100%",
        boxSizing: "border-box"
      }}>
        <DesktopBack rootRoutes={rootRoutes} />
        {children}
      </Box>

      <MobileTabBar links={links} />
    </Box>
  );
};
