"use client";

import { type CSSProperties, useState } from "react";
import { DateHelper, Locale } from "@churchapps/apphelper";
import { getStreamVideoUrl } from "@/helpers/sermonEmbed";
import type { StreamTiming } from "@/helpers/StreamingServiceHelper";
import { useCountdown } from "./useCountdown";

interface Props {
  timing: StreamTiming;
  embedded: boolean;
  logo?: string;
}

function Countdown({ target }: { target: Date }) {
  const remaining = Math.max(0, Math.floor(useCountdown(target) / 1000));
  if (remaining > 86400) {
    const date = DateHelper.locale === "en-US" ? target.toDateString() : DateHelper.formatLocale(target, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    return date + " - " + target.toLocaleString(DateHelper.locale, { hour: "numeric", minute: "numeric" });
  }

  const parts = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60];
  return parts.map(part => String(part).padStart(2, "0")).join(":");
}

export const VideoContainer = ({ timing: { currentService, phase }, embedded, logo }: Props) => {
  const [loadedAt] = useState(Date.now);
  const videoUrl = currentService && phase === "playing" ? getStreamVideoUrl(currentService, loadedAt) : "";
  const style: CSSProperties = {
    height: "100%",
    backgroundSize: "contain",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center",
    backgroundImage: logo && logo !== "null" ? `url(${logo})` : undefined
  };

  const content = () => {
    if (videoUrl) return <iframe id="videoFrame" src={videoUrl} frameBorder={0} allow="autoplay; fullscreen" title={Locale.label("video.sermonVideo")} />;
    if (phase === "ended") return <div id="noVideoContent"><h3>{Locale.label("video.serviceEnded")}</h3></div>;
    return (
      <div id="noVideoContent" style={style}>
        {phase === "countdown" && currentService?.localCountdownTime && (
          <>
            <h3 style={{ fontSize: 24, position: "absolute", bottom: 40, left: 20 }}>{currentService.sermon?.title ?? Locale.label("video.nextServiceTime")}</h3>
            <p style={{ fontSize: 28, position: "absolute", bottom: 0, left: 20 }}><Countdown target={currentService.localCountdownTime} /></p>
          </>
        )}
      </div>
    );
  };

  return <div id="videoContainer" className={embedded ? "embedded" : ""}>{content()}</div>;
};
