import { StyleHelper } from "@churchapps/apphelper/website";
import type { SectionInterface } from "@/helpers/interfaces";

export function SectionStyles({ sections }: { sections: SectionInterface[] }) {
  const css = StyleHelper.getCss(sections);
  const fonts = StyleHelper.getFontUrls(sections);
  return (
    <>
      {fonts.map(url => <link key={url} rel="stylesheet" href={url} precedence="default" />)}
      {css && <style>{css}</style>}
    </>
  );
}
