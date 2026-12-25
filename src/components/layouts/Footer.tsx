"use client";

import Link from "next/link";
import { Grid } from "@mui/material";
import { AppearanceHelper, Locale } from "@churchapps/apphelper";
import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { SectionInterface } from "@/helpers/interfaces";
import Zone from "./Zone";

interface Props {
  config: ConfigurationInterface;
  footerSections: SectionInterface[];
}

export function Footer({ config, footerSections }: Props) {
  const { church, appearance, navLinks, allowDonations } = config;
  if (footerSections?.length) {
    return <footer><Zone church={church} sections={footerSections} zone="siteFooter" churchSettings={appearance} /></footer>;
  }

  const logoUrl = AppearanceHelper.getLogoDark(appearance, "/images/logo.png");
  const navigation = (navLinks ?? []).filter(link => !link.parentId && link.url);
  const links = !navigation.length && allowDonations
    ? [{ id: "give", text: Locale.label("footer.give"), url: "/donate" }]
    : navigation;

  return (
    <footer>
      <div className="section headingsLight linksLightAccent" style={{ backgroundColor: "var(--dark)", color: "var(--light)", paddingTop: 40, paddingBottom: 40 }}>
        <Grid container spacing={2} className="container">
          <Grid size={{ xs: 12, md: 6 }}>
            {logoUrl && <img src={logoUrl} className="img-fluid" id="el-footer-logo" alt={church.name} style={{ maxWidth: "200px" }} />}
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <h2>{church.name}</h2>
            <p>
              {church.address1}<br />
              {church.city && <>{church.city}, {church.state} {church.zip}</>}
            </p>
            {links.length > 0 && (
              <nav aria-label={Locale.label("footer.nav")} style={{ marginTop: 16 }}>
                {links.map(link => (
                  <Link key={link.id} href={link.url || "/"} style={{ color: "var(--light)", marginRight: 16 }} data-testid={`footer-nav-${link.id}`}>{link.text}</Link>
                ))}
              </nav>
            )}
          </Grid>
        </Grid>
      </div>
    </footer>
  );
}
