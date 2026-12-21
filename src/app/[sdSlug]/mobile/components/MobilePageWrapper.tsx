import React from "react";
import { Theme } from "@/components";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { MobileShell } from "./MobileShell";

interface Props {
  sdSlug: string;
  config: ConfigurationInterface;
  children: React.ReactNode;
}

export function MobilePageWrapper({ sdSlug: _sdSlug, config, children }: Props) {

  return (
    <>
      {/* Embedded website pages load their own styles in an iframe. Keep the website's Custom CSS out of the PWA shell;
          the church's App CSS is what applies here (Theme sanitizes it the same way). */}
      <Theme config={{ ...config, globalStyles: { ...config.globalStyles, customCss: config.appCss || "" } }} />
      <MobileShell config={config}>{children}</MobileShell>
    </>
  );
}
