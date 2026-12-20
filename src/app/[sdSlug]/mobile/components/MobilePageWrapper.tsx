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
      {/* Embedded website pages load their own styles in an iframe. Keep site selectors out of the PWA shell. */}
      <Theme config={{ ...config, globalStyles: { ...config.globalStyles, customCss: "" } }} />
      <MobileShell config={config}>{children}</MobileShell>
    </>
  );
}
