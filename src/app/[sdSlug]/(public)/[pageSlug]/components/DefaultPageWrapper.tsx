import type { ReactNode } from "react";
import { SiteLayout } from "@/components/PageLayout";
import { SectionStyles } from "@/components/layouts/SectionStyles";
import { type ConfigurationInterface, fetchCached } from "@/helpers/ConfigHelper";
import type { SectionInterface } from "@/helpers/interfaces";

interface Props {
  config: ConfigurationInterface;
  children: ReactNode;
}

export async function DefaultPageWrapper({ config, children }: Props) {
  const site = config.siteId ? "?siteId=" + config.siteId : "";
  const footerSections = await fetchCached<SectionInterface[]>(
    "/blocks/public/footer/" + config.church.id + site,
    "ContentApi",
    config.keyName || config.church.subDomain || ""
  ).catch(() => []);

  return (
    <>
      <SectionStyles sections={footerSections} />
      <SiteLayout config={config} footerSections={footerSections}>
        <div style={{ paddingTop: 90 }} />
        {children}
        <div style={{ paddingBottom: 90 }} />
      </SiteLayout>
    </>
  );
}
