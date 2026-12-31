"use client";

import React from "react";
import { Box } from "@mui/material";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import { Locale } from "@churchapps/apphelper";
import { useQuery } from "@tanstack/react-query";
import { apiGetOrNull } from "@/helpers/apiGetOrNull";
import type { ChatAttachmentRef } from "../helpers/chatAttachments";

interface AttachmentLink { url: string; fileName?: string; fileType?: string }

// null when the Api says no: the file was deleted, or this person may not read its conversation.
export const useAttachmentLink = (id: string, enabled = true) => useQuery<AttachmentLink | null>({
  queryKey: ["chat-attachment", id],
  queryFn: () => apiGetOrNull<AttachmentLink>(`/messages/attachments/${id}/link`, "MessagingApi"),
  enabled,
  staleTime: 30 * 60 * 1000
});

// A picture arrives after the feed has scrolled to its newest message, so keep a feed that was at the bottom there.
const keepAtBottom = (picture: HTMLElement) => {
  const feed = picture.closest<HTMLElement>("[data-chat-feed]");
  if (feed && feed.scrollHeight - feed.scrollTop - feed.clientHeight <= picture.offsetHeight + 80) feed.scrollTop = feed.scrollHeight;
};

export function ChatAttachment({ id, name }: ChatAttachmentRef) {
  const { data } = useAttachmentLink(id);
  // By url, so a fresh link after an expired one gets its own try.
  const [failedUrl, setFailedUrl] = React.useState<string>();
  const url = data?.url;
  const linkProps = url ? { component: "a" as const, href: url, target: "_blank", rel: "noopener noreferrer" } : {};

  if (url && url !== failedUrl && data.fileType?.startsWith("image/")) {
    return (
      <Box {...linkProps} sx={{ display: "block" }}>
        <Box component="img" src={url} alt={name} onLoad={(e) => keepAtBottom(e.currentTarget)} onError={() => setFailedUrl(url)} sx={{ maxWidth: "100%", borderRadius: "8px", display: "block" }} />
      </Box>
    );
  }
  return (
    <Box {...linkProps} sx={{ display: "flex", alignItems: "center", gap: "8px", minHeight: 32, color: "inherit", fontSize: 15, lineHeight: "21px" }}>
      <InsertDriveFileOutlinedIcon sx={{ fontSize: 20, flex: "none" }} />
      <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{data === null ? Locale.label("mobile.details.attachmentNotAvailable") : name}</Box>
    </Box>
  );
}
