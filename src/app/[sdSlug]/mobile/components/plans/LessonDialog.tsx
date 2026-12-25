"use client";
import React, { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography, Box, Divider, IconButton } from "@mui/material";
import { ArrowBack as ArrowBackIcon } from "@mui/icons-material";
import { Locale } from "@churchapps/apphelper";
import { MarkdownPreviewLight } from "@churchapps/apphelper/markdown";
import { useProviderContent, type ProviderContentProps } from "./useProviderContent";
import { providerMediaType, type ProviderContentChild } from "./providerContent";
import { ContentRenderer } from "./ContentRenderer";

interface Props extends ProviderContentProps {
  sectionId: string;
  sectionName?: string;
  onClose: () => void;
}

export const LessonDialog: React.FC<Props> = (props) => {
  const [selectedChild, setSelectedChild] = useState<ProviderContentChild | null>(null);
  const { content, loading, error, legacyIframeUrl } = useProviderContent(props, "section", props.sectionId);

  const hasChildren = content?.children && content.children.length > 0;

  const renderContent = () => {
    if (legacyIframeUrl) return <ContentRenderer url={legacyIframeUrl} mediaType="iframe" title={Locale.label("mobile.plans.lessonContent")} />;
    if (loading) return <ContentRenderer loading={true} />;
    if (error) return <ContentRenderer error={error} />;

    // Child drill-down
    if (selectedChild) {
      const childUrl = selectedChild.downloadUrl;
      if (childUrl) {
        return (
          <ContentRenderer
            url={childUrl}
            mediaType={selectedChild.mediaType ?? providerMediaType(childUrl)}
            title={selectedChild.label}
            description={selectedChild.description}
          />
        );
      }
      return (
        <Box sx={{ p: 3 }}>
          {selectedChild.description ? (
            <MarkdownPreviewLight value={selectedChild.description} />
          ) : (
            <Typography color="text.secondary" sx={{ textAlign: "center" }}>{Locale.label("mobile.plans.noPreviewItem")}</Typography>
          )}
        </Box>
      );
    }

    // Direct content URL
    if (content?.url) {
      return (
        <ContentRenderer
          url={content.url}
          mediaType={content.mediaType}
          title={props.sectionName}
          description={content.description}
        />
      );
    }

    // Children list (section with actions)
    if (hasChildren) {
      return (
        <Box sx={{ p: 2 }}>
          {content.description && (
            <Box sx={{ mb: 2 }}>
              <MarkdownPreviewLight value={content.description} />
            </Box>
          )}
          <Box>
            {content.children!.map((child, index) => (
              <React.Fragment key={child.id || index}>
                {index > 0 && <Divider />}
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    cursor: "pointer",
                    py: 1.5,
                    px: 1,
                    "&:hover": { bgcolor: "action.hover" },
                    borderRadius: 1
                  }}
                  onClick={() => setSelectedChild(child)}
                >
                  {child.thumbnailUrl && (
                    <Box
                      component="img"
                      src={child.thumbnailUrl}
                      alt=""
                      sx={{ width: 60, height: 34, objectFit: "cover", borderRadius: 1, mr: 1.5, flexShrink: 0 }}
                    />
                  )}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>{child.label}</Typography>
                    {child.description && (
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>{child.description}</Typography>
                    )}
                  </Box>
                </Box>
              </React.Fragment>
            ))}
          </Box>
        </Box>
      );
    }

    // No content
    return (
      <Box sx={{ p: 4, textAlign: "center", minHeight: 200, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <Typography color="text.secondary">{Locale.label("mobile.plans.previewNotAvailableSection")}</Typography>
      </Box>
    );
  };

  return (
    <Dialog open={true} onClose={props.onClose} fullWidth maxWidth="lg">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        {selectedChild && (
          <IconButton size="small" onClick={() => setSelectedChild(null)} sx={{ mr: 1 }}>
            <ArrowBackIcon />
          </IconButton>
        )}
        {selectedChild ? selectedChild.label : (props.sectionName || Locale.label("mobile.plans.lessonSection"))}
      </DialogTitle>
      <DialogContent sx={{ p: 0, overflow: "hidden" }}>
        {renderContent()}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={selectedChild ? () => setSelectedChild(null) : props.onClose}>
          {selectedChild ? Locale.label("mobile.components.back") : Locale.label("mobile.plans.close")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
