"use client";

import React from "react";
import { CircularProgress, IconButton } from "@mui/material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { FileHelper } from "@churchapps/helpers";
import { useQuery } from "@tanstack/react-query";
import { apiGetOrNull } from "@/helpers/apiGetOrNull";
import { MAX_ATTACHMENT_BYTES, attachmentLink, attachmentMimeType } from "../helpers/chatAttachments";
import { mobileTheme } from "./mobileTheme";

interface Props {
  // The conversation to attach to, created when there is none yet. Empty when that failed and the composer has said so.
  ensureConversation: () => Promise<string | null | undefined>;
  // Sends the message; the button itself only uploads.
  onAttached: (markdownLink: string, conversationId: string) => Promise<void>;
  onError: (message: string) => void;
  disabled?: boolean;
  // Hidden rather than unmounted, so an upload in progress still sees the composer's current state when it ends.
  hidden?: boolean;
}

type PresignedUpload = Parameters<typeof FileHelper.uploadPresignedFile>[0];

// Attaches one PDF, JPG or PNG to a chat message. Only for churches with their own Google Drive, Dropbox or OneDrive
// connected: the file goes straight from the browser to that storage.
export function ChatAttachButton(props: Props) {
  const tc = mobileTheme.colors;
  const latest = React.useRef(props);
  React.useEffect(() => { latest.current = props; });
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [progress, setProgress] = React.useState<number | null>(null);
  const uploading = progress !== null;

  const { data } = useQuery<{ available?: boolean } | null>({
    queryKey: ["chat-attachments-available"],
    queryFn: () => apiGetOrNull("/storage/formUploads", "ContentApi"),
    staleTime: 30 * 60 * 1000
  });
  if (!data?.available) return null;

  const upload = async (file: File) => {
    const mimeType = attachmentMimeType(file.name);
    if (!mimeType) return props.onError(Locale.label("mobile.details.attachmentUnsupported"));
    if (file.size > MAX_ATTACHMENT_BYTES) return props.onError(Locale.label("mobile.details.attachmentTooLarge"));
    setProgress(0);
    try {
      const conversationId = await props.ensureConversation();
      if (!conversationId) return;
      const { upload: presigned, uploadToken, fileName }: { upload: PresignedUpload; uploadToken: string; fileName: string } =
        await ApiHelper.post("/messages/attachments/uploadUrl", { conversationId, fileName: file.name, mimeType, size: file.size }, "MessagingApi");
      await FileHelper.uploadPresignedFile(presigned, file, setProgress);
      const saved: { id: string } = await ApiHelper.post("/messages/attachments", { conversationId, uploadToken, fileName }, "MessagingApi");
      await latest.current.onAttached(attachmentLink(window.location.origin, saved.id, file.name), conversationId);
    } catch {
      latest.current.onError(Locale.label("mobile.details.attachmentUploadFailed"));
    } finally {
      setProgress(null);
    }
  };

  if (props.hidden) return null;
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept=".pdf,.jpg,.jpeg,.png"
        data-testid="chat-attach-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <IconButton
        aria-label={Locale.label(uploading ? "mobile.details.attachmentUploading" : "mobile.details.attachFile")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
        disabled={uploading || props.disabled}
        sx={{ flexShrink: 0, color: tc.textSecondary, width: 44, height: 44 }}
      >
        {uploading
          ? <CircularProgress size={20} variant={progress > 0 && progress < 100 ? "determinate" : "indeterminate"} value={progress} sx={{ color: tc.primary }} />
          : <AttachFileIcon sx={{ fontSize: 22 }} />}
      </IconButton>
    </>
  );
}
