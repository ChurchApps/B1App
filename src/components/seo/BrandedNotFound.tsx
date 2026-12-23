"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Box, Button, Typography } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import { labelLanguage } from "@/helpers/language";

interface Props { churchName?: string; logo?: string; homeUrl?: string; }

export function BrandedNotFound({ churchName, logo, homeUrl = "/" }: Props) {
  // This page renders outside ClientLayout, so it loads its own labels when the visitor reads another language.
  const [translated, setTranslated] = useState(false);
  useEffect(() => {
    if (labelLanguage(navigator.language) !== "en") EnvironmentHelper.initLocale().then(() => setTranslated(true)).catch(() => {});
  }, []);
  const label = (key: string, english: string) => (translated ? Locale.label(key, english) : english);
  const withChurch = (text: string) => text.replace("{}", () => churchName || "");

  return (
    <Box sx={{ minHeight: "80vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", px: 3, py: 8 }}>
      {logo ? (
        <img src={logo} alt={churchName || label("notFoundPage.home", "Home")} style={{ maxWidth: 280, maxHeight: 90, marginBottom: 32 }} />
      ) : null}
      <Typography variant="h1" sx={{ fontSize: { xs: 64, sm: 88 }, fontWeight: 700, lineHeight: 1 }}>404</Typography>
      <Typography variant="h5" sx={{ mt: 2, fontWeight: 600 }}>{label("notFoundPage.title", "Page not found")}</Typography>
      <Typography sx={{ mt: 1.5, maxWidth: 460, color: "text.secondary" }}>
        {churchName
          ? withChurch(label("notFoundPage.bodyChurch", "We couldn't find the page you were looking for on {}'s site."))
          : label("notFoundPage.body", "We couldn't find the page you were looking for.")}
      </Typography>
      <Button component={Link} href={homeUrl} variant="contained" sx={{ mt: 4 }}>
        {churchName ? withChurch(label("notFoundPage.returnTo", "Return to {}")) : label("notFoundPage.returnHome", "Return home")}
      </Button>
    </Box>
  );
}
