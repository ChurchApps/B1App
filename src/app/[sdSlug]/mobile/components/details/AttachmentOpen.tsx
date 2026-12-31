"use client";

import React from "react";
import { Locale } from "@churchapps/apphelper";
import UserContext from "@/context/UserContext";
import { PageHead, SignInPrompt } from "../kit";
import { useAttachmentLink } from "../ChatAttachment";
import { LoadErrorAlert } from "../LoadErrorAlert";
import { ScreenSkeleton } from "../ScreenSkeleton";

// A chat attachment's link opened outside the chat, for example from B1 Admin: goes on to the file itself.
export const AttachmentOpen = ({ id }: { id: string }) => {
  const signedIn = !!React.useContext(UserContext)?.userChurch?.jwt;
  const { data, isError, refetch } = useAttachmentLink(id, signedIn);
  const url = data?.url;

  React.useEffect(() => {
    if (url) window.location.replace(url);
  }, [url]);

  if (!signedIn) return <SignInPrompt title={Locale.label("mobile.details.signInRequired")} lede={Locale.label("mobile.details.signInToViewAttachment")} />;
  if (isError) return <LoadErrorAlert onRetry={refetch} />;
  if (data === null) return <PageHead title={Locale.label("mobile.details.attachmentNotAvailable")} lede={Locale.label("mobile.details.attachmentRemoved")} />;
  return <ScreenSkeleton />;
};
