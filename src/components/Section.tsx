"use client";

import React, { CSSProperties, useState } from "react";
import { ElementInterface, SectionInterface } from "@/helpers";
import { Box, Container } from "@mui/material";
import { DraggableWrapper, DroppableArea, SectionDivider, parseDividerConfig } from "@churchapps/apphelper/website";
import { Element } from "./Element";
import { YoutubeBackground } from "./YoutubeBackground";
import { ApiHelper } from "@churchapps/apphelper";
import type { AppearanceInterface } from "@churchapps/apphelper";
import type { ChurchInterface } from "@churchapps/helpers";
import { StyleHelper } from "@churchapps/apphelper/website";
import { b1ImageOptimizer } from "@/helpers/imageOptimizer";

interface Props {
  first?: boolean,
  section: SectionInterface,
  church?: ChurchInterface;
  churchSettings: AppearanceInterface;
  onEdit?: (section: SectionInterface | null, element: ElementInterface | null) => void;
  onMove?: () => void;
}

// Custom CSS class names entered by the site admin; keep only valid identifiers.
const customClasses = (value: unknown) => (typeof value === "string" ? value : "").split(/\s+/).filter(c => /^-?[_a-zA-Z][_a-zA-Z0-9-]*$/.test(c)).join(" ");

export const Section: React.FC<Props> = props => {
  const [isDragging, setIsDragging] = useState(false);

  const getAnswers = (): Record<string, unknown> => {
    if (props.section.answers) return props.section.answers;
    if (props.section.answersJSON) { try { return JSON.parse(props.section.answersJSON); } catch { return {}; } }
    return {};
  };
  const answers = getAnswers();
  const dividerTop = parseDividerConfig(answers.dividerTop);
  const dividerBottom = parseDividerConfig(answers.dividerBottom);
  const hasDivider = !!(dividerTop || dividerBottom);

  const getElements = () => {
    const result: React.ReactElement[] = [];
    props.section?.elements?.forEach(e => {
      const textColor = StyleHelper.getTextColor(props.section?.textColor || "", {}, props.churchSettings);
      result.push(<Element key={e.id} element={e} onEdit={props.onEdit} onMove={props.onMove} church={props.church} churchSettings={props.churchSettings} textColor={textColor} />);
    });
    return result;
  };

  const getStyle = () => {

    let result: CSSProperties = {};
    const bg = props.section.background;
    if (bg && bg.indexOf("/") > -1) {
      result = { backgroundImage: b1ImageOptimizer.background(bg) };
      if (props.section.answers?.focalPoint) result.backgroundPosition = String(props.section.answers.focalPoint);
    } else if (bg) {
      result = { background: bg };
    }
    if (props.section.textColor?.startsWith("var(")) result.color = props.section.textColor;

    result = { ...result };
    return result;
  };

  const getVisibilityClasses = () => {
    let result = "";
    if (props.section.styles?.desktop?.display === "none") result += " hiddenOnDesktop";
    if (props.section.styles?.mobile?.display === "none") result += " hiddenOnMobile";
    return result;
  };

  const getVideoClassName = () => {
    let result = "sectionVideo";
    const custom = customClasses(answers.cssClass);
    if (custom) result += " " + custom;
    if (props.section.textColor === "light") result += " sectionDark";
    if (props.first) result += " sectionFirst";
    if (props.onEdit) result += " sectionWrapper";
    result += getVisibilityClasses();
    return result;
  };

  const getClassName = () => {
    let result = "section";
    const custom = customClasses(answers.cssClass);
    if (custom) result += " " + custom;
    const bg = props.section.background;
    if (bg && bg.indexOf("/") > -1) result += " sectionBG";
    if (props.section.textColor === "light") result += " sectionDark";
    if (props.first) result += " sectionFirst";
    if (props.onEdit) result += " sectionWrapper";
    if (hasDivider) result += " sectionWithDivider";
    result += getVisibilityClasses();

    let hc = props.section.headingColor;
    if (hc) {
      hc = hc.replace("var(--", "").replace(")", "");
      result += " headings" + hc[0].toUpperCase() + hc.slice(1);
    }
    let lc = props.section.linkColor;
    if (lc) {
      lc = lc.replace("var(--", "").replace(")", "");
      result += " links" + lc[0].toUpperCase() + lc.slice(1);
    }

    return result;
  };

  interface DropData {
    data?: ElementInterface;
    elementType?: string;
    blockId?: string;
  }

  const handleDrop = (data: DropData, sort: number) => {
    if (data.data) {
      const element: ElementInterface = data.data;
      element.sort = sort;
      element.sectionId = props.section.id;
      ApiHelper.post("/elements", [element], "ContentApi").then(() => { props.onMove?.(); });
    } else {
      const element: ElementInterface = { sectionId: props.section.id, elementType: data.elementType, sort, blockId: props.section.blockId };
      if (data.blockId) element.answersJSON = JSON.stringify({ targetBlockId: data.blockId });
      else if (data.elementType === "row") element.answersJSON = JSON.stringify({ columns: "6,6" });
      else if (data.elementType === "box") element.answersJSON = JSON.stringify({ background: "var(--light)", text: "var(--dark)" });
      props.onEdit?.(null, element);
    }
  };

  const getAddElement = (s: number) => {
    const sort = s;
    return (<DroppableArea accept={["element", "elementBlock"]} onDrop={(data) => handleDrop(data, sort)} updateIsDragging={(dragging) => setIsDragging(dragging)} />);
  };

  const contents = (<Container>
    {props.onEdit && getAddElement(0)}
    {getElements()}
  </Container>);


  const getSectionAnchor = () => {
    if (props.section.answers?.sectionId) return <a id={String(props.section.answers?.sectionId)} className="sectionAnchor"></a>;
    else return <></>;
  };

  const getId = () => {
    let result = "section-" + props.section.answers?.sectionId?.toString();
    if (result === "section-undefined") result = "section-" + props.section.id;
    return result;
  };

  let result = <></>;
  const sectionBg = props.section.background;
  if (sectionBg && sectionBg.indexOf("youtube:") > -1) {
    const youtubeId = sectionBg.split(":")[1];
    result = (<>{getSectionAnchor()}<YoutubeBackground isDragging={isDragging} id={getId()} videoId={youtubeId} overlay="rgba(0,0,0,.4)" contentClassName={getVideoClassName()}>{contents}</YoutubeBackground></>);
  } else result = (<>{getSectionAnchor()}<Box component="div" sx={{ ":before": { opacity: (props.section.answers?.backgroundOpacity) ? props.section.answers.backgroundOpacity + " !important" : "", background: props.section.answers?.overlayColor ? props.section.answers.overlayColor + " !important" : "" } }} style={getStyle()} className={getClassName()} id={getId()}>{dividerTop && <SectionDivider position="top" {...dividerTop} />}{dividerBottom && <SectionDivider position="bottom" {...dividerBottom} />}{contents}</Box></>);

  if (props.onEdit) {
    return (
      <DraggableWrapper dndType="section" elementType="section" data={props.section} onDoubleClick={() => props.onEdit?.(props.section, null)}>
        {result}
      </DraggableWrapper>
    );
  } else return result;
};
