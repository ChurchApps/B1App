import { ChatHelper } from "@/helpers/ChatHelper";
import React from "react";
import { Permissions } from "@churchapps/helpers";
import { ApiHelper, UserHelper } from "@churchapps/apphelper";
import type { MessageInterface } from "@churchapps/helpers";
import { Icon } from "@mui/material";

interface Props { message: MessageInterface }

export const ChatMessage: React.FC<Props> = (props) => {

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    ApiHelper.delete("/messages/" + props.message.id, "MessagingApi");
  };

  const canDelete = UserHelper.checkAccess(Permissions.contentApi.chat.host);
  const className = props.message.displayName?.includes("Facebook") ? "message understate" : "message";
  return (
    <div className={className}>
      {canDelete && <span className="delete"><a href="about:blank" onClick={handleDelete} data-testid="chat-delete-message-link"><Icon>delete</Icon></a></span>}
      <b>{props.message.displayName}:</b> <span dangerouslySetInnerHTML={{ __html: ChatHelper.insertLinks(props.message.content || "") }}></span>
    </div>
  );
};

