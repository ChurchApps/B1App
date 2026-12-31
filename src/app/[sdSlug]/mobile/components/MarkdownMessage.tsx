"use client";

import React from "react";
import { Box, type SxProps, type Theme } from "@mui/material";
import { MarkdownPreviewLight } from "@churchapps/apphelper/markdown";
import { withHardBreaks } from "./formatting";
import { splitAttachments } from "../helpers/chatAttachments";
import { ChatAttachment } from "./ChatAttachment";

interface Props {
  text: string;
  sx?: SxProps<Theme>;
}

// Chat and note text rendered as light markdown: **bold**, _italic_, lists, autolinked URLs.
export function MarkdownMessage({ text, sx }: Props) {
  const ref = React.useRef<HTMLDivElement>(null);

  // Links in messages have always opened in a new tab.
  React.useEffect(() => {
    ref.current?.querySelectorAll("a").forEach((a) => {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    });
  }, [text]);

  return (
    <Box
      ref={ref}
      data-testid="message-text"
      sx={[
        { overflowWrap: "anywhere", "& p": { m: 0 }, "& p + p": { mt: "8px" }, "& ul, & ol": { my: "4px", pl: "20px" }, "& a": { color: "inherit", textDecoration: "underline", overflowWrap: "anywhere" } },
        ...(Array.isArray(sx) ? sx : [sx])
      ]}
    >
      <MarkdownPreviewLight value={withHardBreaks(text)} />
    </Box>
  );
}

export function ChatMessageContent({ text: content, sx }: Props) {
  const { text, attachments } = splitAttachments(content);
  const imageUrl = /https?:\/\/\S+\.(jpg|jpeg|png|gif|webp|svg)(\?\S*)?/gi;
  const images = text.match(imageUrl);
  const message = (images ? text.replace(imageUrl, "") : text).trim();
  return (
    <>
      {message && <MarkdownMessage text={message} sx={sx} />}
      {images?.map((url, index) => (
        <Box key={index} component="img" src={url} alt="" sx={{ maxWidth: "100%", borderRadius: "8px", mt: message || index > 0 ? 0.5 : 0, display: "block" }} />
      ))}
      {attachments.map((attachment, index) => (
        <Box key={attachment.id} sx={{ mt: message || images || index > 0 ? 0.5 : 0 }}><ChatAttachment {...attachment} /></Box>
      ))}
    </>
  );
}
