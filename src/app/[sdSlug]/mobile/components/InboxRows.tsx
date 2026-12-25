"use client";

import { useRouter } from "next/navigation";
import { Avatar } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import type { Conversation, NotificationItem } from "../helpers/inbox";
import { openExternal } from "../helpers/dashboardLinks";
import { mobileTheme } from "./mobileTheme";
import { deriveNotificationUrl, formatRelative, getInitials } from "./util";
import { Row, StatusBadge } from "./kit";

const tc = mobileTheme.colors;

export const ConversationAvatar = ({ conversation }: { conversation: Conversation }) => (
  <Avatar src={conversation.personPhoto || undefined} alt={conversation.personName} sx={{ width: 36, height: 36, flex: "none", bgcolor: tc.chip, color: tc.onChip, fontSize: 13, fontWeight: 600 }}>
    {getInitials(conversation.personName)}
  </Avatar>
);

export const NotificationRow = ({ notification, onClose }: { notification: NotificationItem; onClose?: () => void }) => {
  const router = useRouter();
  const href = deriveNotificationUrl(notification);

  const navigate = () => {
    if (!href) return;
    onClose?.();
    if (/^https?:/.test(href)) openExternal(href);
    else router.push(href);
  };

  return (
    <Row
      onClick={href ? navigate : undefined}
      title={notification.message || ""}
      subtitle={formatRelative(notification.timeSent)}
      trailing={notification.isNew ? <StatusBadge tone="pri">{Locale.label("mobile.inbox.new")}</StatusBadge> : undefined}
      sx={onClose ? { minHeight: 48 } : undefined}
    />
  );
};
