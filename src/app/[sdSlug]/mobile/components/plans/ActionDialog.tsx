"use client";
import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { useProviderContent, type ProviderContentProps } from "./useProviderContent";
import { ContentRenderer } from "./ContentRenderer";

interface Props extends ProviderContentProps {
  actionId: string;
  contentName?: string;
  onClose: () => void;
}

export const ActionDialog: React.FC<Props> = (props) => {
  const { content, loading, error, legacyIframeUrl } = useProviderContent(props, "action", props.actionId);

  return (
    <Dialog open={true} onClose={props.onClose} fullWidth maxWidth="lg">
      <DialogTitle>{props.contentName || Locale.label("mobile.plans.action")}</DialogTitle>
      <DialogContent sx={{ p: 0, overflow: "hidden" }}>
        {legacyIframeUrl ? (
          <ContentRenderer url={legacyIframeUrl} mediaType="iframe" title={Locale.label("mobile.plans.actionContent")} />
        ) : (
          <ContentRenderer
            url={content?.url}
            mediaType={content?.mediaType}
            title={props.contentName}
            description={content?.description}
            loading={loading}
            error={error || undefined}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={props.onClose}>{Locale.label("mobile.plans.close")}</Button>
      </DialogActions>
    </Dialog>
  );
};
