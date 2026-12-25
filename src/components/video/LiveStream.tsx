"use client";

import { useEffect, useState, type ReactElement } from "react";
import type { AppearanceInterface } from "@churchapps/apphelper";
import { InteractionContainer } from "./InteractionContainer";
import { VideoContainer } from "./VideoContainer";
import { StreamingHeader } from "./StreamingHeader";
import { useLiveStream } from "./useLiveStream";

interface Props {
  keyName: string;
  appearance: AppearanceInterface;
  includeInteraction: boolean;
  includeHeader: boolean;
  offlineContent?: ReactElement;
}

export const LiveStream = ({ keyName, appearance, includeInteraction, includeHeader, offlineContent }: Props) => {
  const { streamConfig, timing, chatState } = useLiveStream(keyName, includeInteraction);
  const [isClient, setIsClient] = useState(false);
  useEffect(() => { setIsClient(true); }, []);

  if (offlineContent && isClient && !timing.showPlayer) return offlineContent;

  return (
    <div id="liveContainer">
      {includeHeader && <StreamingHeader user={chatState.user} updateName={chatState.updateName} config={streamConfig} appearance={appearance} />}
      <div id="liveBody">
        <VideoContainer timing={timing} embedded={!includeHeader} logo={appearance?.logoDark} />
        {includeInteraction && streamConfig && <InteractionContainer chatState={chatState} config={streamConfig} embedded={!includeHeader} />}
      </div>
    </div>
  );
};
