"use client";

import { Locale } from "@churchapps/apphelper";
import { DateHelper } from "@churchapps/helpers";
import type { ChatStateInterface } from "@/helpers/interfaces";
import { Attendance } from "./Attendance";
import { ChatSend } from "./ChatSend";
import { ChatReceive } from "./ChatReceive";
import { ChatName } from "./ChatName";

interface Props {
  chatState: ChatStateInterface;
  visible: boolean;
  embedded: boolean;
  host?: boolean;
}

export const Chat = ({ chatState, visible, embedded, host = false }: Props) => {
  const { user, chatStart, updateName } = chatState;
  const conversation = host ? chatState.hostConversation : chatState.mainConversation;
  if (!conversation) return null;
  const conversationId = conversation.id || "";
  const chatOpen = host || chatState.chatOpen;

  return (
    <div className={chatOpen ? "chatContainer" : "chatContainer chatDisabled"} style={visible ? {} : { display: "none" }}>
      <Attendance conversationId={conversationId} />
      <ChatReceive conversationId={conversationId} />
      {embedded && !host && <ChatName embeddedUser={user} updateFunction={updateName} />}
      {chatOpen
        ? <ChatSend conversation={conversation} user={user} />
        : <div id="chatClosed">{Locale.label("video.chat.chatOpensAt").replace("{}", chatStart?.toLocaleTimeString(DateHelper.locale, { hour: "numeric", minute: "2-digit" }) || "")}</div>}
    </div>
  );
};
