"use client";

import React, { useState } from "react";
import { Icon, Box } from "@mui/material";
import type { StreamingTabInterface, StreamConfigInterface, ChatStateInterface } from "@/helpers/interfaces";
import { streamTabUrl, TAB_SANDBOX } from "./streamTabs";
import { Chat } from "./chat/Chat";

interface Props {
  config: StreamConfigInterface;
  chatState: ChatStateInterface;
  embedded: boolean;
}

export const InteractionContainer = ({ config, chatState, embedded }: Props) => {
  const [selectedTab, setSelectedTab] = useState(0);
  const [visited, setVisited] = useState(() => new Set([0]));
  const tabs = config.tabs?.filter(tab => tab.type !== "prayer") || [];

  const selectTab = (index: number) => (event: React.MouseEvent) => {
    event.preventDefault();
    if (!visited.has(index)) setVisited(new Set(visited).add(index));
    setSelectedTab(index);
  };

  const renderPanel = (tab: StreamingTabInterface, index: number) => {
    const visible = index === selectedTab;
    if (tab.type === "chat" || tab.type === "hostchat") {
      return <Chat chatState={chatState} visible={visible} embedded={embedded} host={tab.type === "hostchat"} />;
    }

    const src = streamTabUrl(tab);
    return (
      <div id={`frame${index}`} className="frame" style={visible ? {} : { display: "none" }}>
        {src && <iframe src={src} frameBorder="0" title={`frame${index}`} sandbox={TAB_SANDBOX} />}
      </div>
    );
  };

  return (
    <div id="interactionContainer">
      <table id="streamingAltTabs">
        <tbody>
          <tr>
            {tabs.map((tab, index) => (
              <td key={index}>
                <a href="about:blank" onClick={selectTab(index)} className="streamingAltTab">
                  <Icon sx={{ mr: "5px" }}>{tab.icon}</Icon>
                </a>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      {tabs.map((tab, index) => (
        <React.Fragment key={index}>
          <a href="about:blank" onClick={selectTab(index)} className={tab.updated && !visited.has(index) ? "streamingTab flashing" : "streamingTab"}>
            <Box sx={{ display: "flex", alignItems: "center" }}><Icon sx={{ mx: "5px" }}>{tab.icon}</Icon>{tab.text}</Box>
          </a>
          {renderPanel(tab, index)}
        </React.Fragment>
      ))}
    </div>
  );
};
