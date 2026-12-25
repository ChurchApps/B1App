"use client";

import type { AppearanceInterface } from "@churchapps/apphelper";
import type { ChurchInterface } from "@churchapps/helpers";
import type { SectionInterface } from "@/helpers/interfaces";
import { Section } from "../Section";
import { SectionBlock } from "../SectionBlock";
import { SectionErrorBoundary } from "../SectionErrorBoundary";

interface Props {
  church: ChurchInterface;
  churchSettings: AppearanceInterface;
  sections: SectionInterface[];
  zone: string;
}

export default function Zone({ church, churchSettings, sections, zone }: Props) {
  return sections.filter(section => section.zone === zone).map((section, index) => (
    <SectionErrorBoundary key={`${section.id || index}-${zone}`}>
      {section.targetBlockId
        ? <SectionBlock section={section} churchSettings={churchSettings} />
        : <Section section={section} first={index === 0} church={church} churchSettings={churchSettings} />}
    </SectionErrorBoundary>
  ));
}
