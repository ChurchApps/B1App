import type { ReactNode } from "react";
import { Box, Card, CssBaseline } from "@mui/material";
import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { PageInterface, SectionInterface } from "@/helpers/interfaces";
import { b1ImageOptimizer } from "@/helpers/imageOptimizer";
import { Header } from "./Header";
import { Footer } from "./layouts/Footer";
import { SectionStyles } from "./layouts/SectionStyles";
import Zone from "./layouts/Zone";

interface PageProps {
  config: ConfigurationInterface;
  pageData: PageInterface;
}

interface SiteLayoutProps {
  config: ConfigurationInterface;
  pageData?: PageInterface;
  footerSections: SectionInterface[];
  children: ReactNode;
}

export function SiteLayout({ config, pageData, footerSections, children }: SiteLayoutProps) {
  const embedded = pageData?.layout === "embed";
  const centered = pageData?.layout === "cleanCentered";
  const showNavigation = !embedded && !centered;
  const main = <main id="main-content"><div className="page">{children}</div></main>;

  return (
    <>
      <CssBaseline />
      <div id={embedded ? "embeddedLayout" : undefined}>
        {showNavigation && <Header config={config} overlayContent={pageData?.url === "/"} sections={pageData?.sections ?? []} />}
        {centered ? (
          <Box sx={{ backgroundColor: "#f9f9f9", minHeight: "100vh" }}>
            <Box sx={{ maxWidth: "930px", margin: "auto", paddingY: "72px" }}>
              <Card>{main}</Card>
            </Box>
          </Box>
        ) : main}
        {showNavigation && <Footer config={config} footerSections={footerSections} />}
      </div>
    </>
  );
}

export function PageLayout({ config, pageData }: PageProps) {
  const sections = pageData.sections ?? [];
  const background = sections[0]?.background ?? "";
  const preloadImage = background.includes("/") && !background.includes("youtube:");
  const footerSections = sections.filter(section => section.zone === "siteFooter");

  return (
    <>
      {preloadImage && <link rel="preload" as="image" href={b1ImageOptimizer.backgroundSrc(background)} fetchPriority="high" />}
      <SectionStyles sections={sections} />
      <SiteLayout config={config} pageData={pageData} footerSections={footerSections}>
        <Zone church={config.church} sections={sections} zone="main" churchSettings={config.appearance} />
      </SiteLayout>
    </>
  );
}
