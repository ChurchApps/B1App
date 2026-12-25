"use client";

import { useState } from "react";
import { Button, FormControl, InputLabel, OutlinedInput } from "@mui/material";
import { ApiHelper, Locale, UserHelper } from "@churchapps/apphelper";
import type { ConversationInterface, MessageInterface } from "@churchapps/helpers";
import type { ChatUserInterface } from "@/helpers/interfaces";
import { Emojis } from "./Emojis";

export const ChatSend = ({ conversation, user }: { conversation: ConversationInterface, user: ChatUserInterface }) => {
  const [message, setMessage] = useState("");
  const [showEmojis, setShowEmojis] = useState(false);
  const label = Locale.label("video.chat.message");

  const sendMessage = () => {
    const content = message.trim();
    setMessage("");
    if (!content) return;

    const { firstName, lastName } = user;
    const msg: MessageInterface = {
      churchId: conversation.churchId,
      content,
      conversationId: conversation.id,
      displayName: `${firstName} ${lastName}`,
      messageType: "message"
    };
    const send = ApiHelper.isAuthenticated && UserHelper.user
      ? ApiHelper.post("/messages", [msg], "MessagingApi")
      : ApiHelper.postAnonymous("/messages/send", [msg], "MessagingApi");
    Promise.resolve(send).catch(error => console.error("Failed to send chat message:", error));
  };

  return (
    <div id="chatSend">
      {showEmojis && <Emojis selectedFunction={emoji => setMessage(previous => previous + emoji)} />}
      <div id="sendPublic">
        <FormControl fullWidth variant="outlined" size="small" sx={{ marginTop: "2px", marginBottom: "1px" }}>
          <InputLabel htmlFor="sendChatText">{label}</InputLabel>
          <OutlinedInput
            id="sendChatText"
            name="sendChatText"
            type="text"
            label={label}
            value={message}
            onChange={event => setMessage(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter") sendMessage(); }}
            autoComplete="off"
            style={{ paddingRight: 4 }}
            data-testid="chat-message-input"
            aria-label={Locale.label("video.chat.typeMessage")}
            endAdornment={(
              <>
                <Button
                  variant="outlined"
                  size="small"
                  style={{ paddingRight: 8, paddingLeft: 8, minWidth: 0, marginRight: 5 }}
                  onClick={() => setShowEmojis(previous => !previous)}
                  data-field="sendText"
                  className="emojiButton"
                  data-testid="emoji-button"
                  aria-label={Locale.label("video.chat.openEmojiPicker")}
                >
                  <span role="img" aria-label={Locale.label("video.chat.emoji")}>😀</span>
                </Button>
                <Button variant="contained" onClick={sendMessage} size="small" data-testid="send-message-button" aria-label={Locale.label("video.chat.sendMessageAria")}>
                  {Locale.label("video.chat.send")}
                </Button>
              </>
            )}
          />
        </FormControl>
      </div>
    </div>
  );
};
