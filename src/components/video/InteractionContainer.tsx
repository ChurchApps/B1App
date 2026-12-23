"use client";
import React from "react";

import { Icon, Box } from "@mui/material";
import { StreamingTabInterface, EnvironmentHelper, StreamConfigInterface, ChatStateInterface } from "@/helpers";
import { HostChat } from "./chat/host";
import { Chat } from "./chat/Chat";

const TAB_SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";

interface Props {
  config: StreamConfigInterface,
  chatState: ChatStateInterface,
  embedded: boolean,
}

export const InteractionContainer: React.FC<Props> = (props) => {
  const [selectedTab, setSelectedTab] = React.useState(0);

  // Prayer tabs were never built, so one saved earlier would open an empty panel.
  const tabs = props.config.tabs?.filter((t) => t.type !== "prayer");

  const selectTab = (index: number) => { setSelectedTab(index); };

  const getAltTabs = () => {
    const result = [];
    if (tabs != null) {
      for (let i = 0; i < tabs.length; i++) {
        const t = tabs[i];
        result.push(<td key={i}><a href="about:blank" onClick={(e: React.MouseEvent) => { e.preventDefault(); selectTab(i); }} className="streamingAltTab"><Icon sx={{ marginRight: "5px" }}>{t.icon}</Icon></a></td>);
      }
    }
    return result;
  };

  const getFlashing = (visible: boolean, t: StreamingTabInterface) => {
    let result = false;
    if (!visible) result = t.updated === true;
    else t.updated = false;
    return result;
  };

  const getIframe = (tab: StreamingTabInterface, i: number, visible: boolean) => (
    <div key={i} id={"frame" + i.toString()} className="frame" style={(!visible) ? { display: "none" } : {}}>
      {/^https?:\/\//i.test(tab.url || "") ? <iframe src={tab.url} frameBorder="0" title={"frame" + i.toString()} sandbox={TAB_SANDBOX} /> : null}
    </div>);

  const getPage = (tab: StreamingTabInterface, i: number, visible: boolean) => {

    let url = tab.url;
    if (!url.startsWith("http") && !url.startsWith("/stream")) url = EnvironmentHelper.Common.ContentRoot + "/" + url;

    const isHttp = /^https?:\/\//i.test(url);
    const src = url.startsWith("/stream") || isHttp ? url : "";
    return (<div key={i} id={"frame" + i.toString()} className="frame" style={(!visible) ? { display: "none" } : {}}>
      {src ? <iframe src={src} frameBorder="0" title={"frame" + i.toString()} sandbox={TAB_SANDBOX} /> : null}
    </div>);
  };

  const getItems = () => {
    const result = [];
    if (tabs != null) {
      for (let i = 0; i < tabs.length; i++) {
        const t = tabs[i];
        const visible = i === selectedTab;
        const className = getFlashing(visible, t) ? "streamingTab flashing" : "streamingTab";

        result.push(<a key={"anchor" + i.toString()} href="about:blank" onClick={(e: React.MouseEvent) => { e.preventDefault(); selectTab(i); }} className={className}>
          <Box sx={{ display: "flex", alignItems: "center" }}><Icon sx={{ marginRight: "5px", marginLeft: "5px" }}>{t.icon}</Icon>{t.text}</Box>
        </a>);

        switch (t.type) {
          case "chat":
            if (props.chatState?.mainConversation) {
              result.push(<Chat key={i} conversation={props.chatState.mainConversation} user={props.chatState.user} visible={visible} enableAttendance={true} embedded={props.embedded} />);
            }
            break;
          case "hostchat":
            if (props.chatState?.hostConversation) {
              result.push(<HostChat key={i} conversation={props.chatState.hostConversation} user={props.chatState.user} visible={visible} />);
            }
            break;
          case "page":
            result.push(getPage(t, i, visible));
            break;
          default:
            result.push(getIframe(t, i, visible));
            break;
        }
      }
    }
    return result;
  };

  return (
    <div id="interactionContainer">
      <table id="streamingAltTabs">
        <tbody>
          <tr>{getAltTabs()}</tr>
        </tbody>
      </table>
      {getItems()}
    </div>
  );
};

