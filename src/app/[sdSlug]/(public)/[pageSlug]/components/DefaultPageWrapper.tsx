import React from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/layouts/Footer";
import { ConfigurationInterface, fetchCached } from "@/helpers/ConfigHelper";
import type { SectionInterface } from "@/helpers/interfaces";
import { CssBaseline } from "@mui/material";
import { StyleHelper } from "@churchapps/apphelper/website";

type Props = {
  overlayContent?: boolean;
  ogDescription?: string;
  config?: ConfigurationInterface
  children: React.ReactNode;
  linkColor?: string;
};


export async function DefaultPageWrapper(props: Props) {
  const config = props.config as ConfigurationInterface;

  let footerSections: SectionInterface[] = [];
  try {
    footerSections = await fetchCached<SectionInterface[]>("/blocks/public/footer/" + config.church.id + (config.siteId ? "?siteId=" + config.siteId : ""), "ContentApi", config.keyName || config.church.subDomain || "");
  } catch { /* render the page without footer blocks */ }

  // Built pages get these from PageLayout; built-in pages only have the footer sections to style.
  const footerCss = StyleHelper.getCss(footerSections);
  const footerFontUrls = StyleHelper.getFontUrls(footerSections);

  return (<>
    <CssBaseline />
    {footerFontUrls.map((url) => <link key={url} rel="stylesheet" href={url} precedence="default" />)}
    {footerCss && <style>{footerCss}</style>}
    <div>
      <Header config={config} overlayContent={!!props.overlayContent} sections={[]} linkColor={props.linkColor} />
      <main id="main-content">
        <div className="page">
          {!props.overlayContent && <div style={{ paddingTop: 90 }}></div>}

          {props.children}

          {!props.overlayContent && <div style={{ paddingBottom: 90 }}></div>}
        </div>
      </main>
      <Footer config={config} footerSections={footerSections} />
    </div>
  </>);


}
