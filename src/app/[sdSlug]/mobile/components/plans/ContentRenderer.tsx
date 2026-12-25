"use client";
import React from "react";
import { Box, Typography, CircularProgress } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { MarkdownPreviewLight } from "@churchapps/apphelper/markdown";
import { previewMediaType, type ProviderContent } from "./providerContent";

interface ContentRendererProps {
  url?: string;
  mediaType?: ProviderContent["mediaType"];
  title?: string;
  description?: string;
  loading?: boolean;
  error?: string;
}

const PreviewFrame = ({ url, title }: { url: string; title: string }) => {
  const [height, setHeight] = React.useState(() => typeof window === "undefined" ? 500 : window.innerHeight * 0.7);

  React.useEffect(() => {
    const resize = (event: MessageEvent) => {
      if (typeof event.data?.height === "number") setHeight(Math.max(event.data.height + 20, window.innerHeight * 0.7));
    };
    window.addEventListener("message", resize);
    return () => window.removeEventListener("message", resize);
  }, []);

  return <iframe src={url} title={title} style={{ width: "100%", height, border: "none", display: "block" }} />;
};

export const ContentRenderer: React.FC<ContentRendererProps> = ({
  url,
  mediaType,
  title,
  description,
  loading,
  error
}) => {
  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", py: 4, minHeight: 200 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 4, textAlign: "center" }}>
        <Typography color="error" gutterBottom>{error}</Typography>
        <Typography color="text.secondary" variant="body2">
          {Locale.label("mobile.plans.previewFailed")}
        </Typography>
      </Box>
    );
  }

  if (!url) {
    if (description || mediaType === "text") {
      return (
        <Box sx={{ p: 3 }}>
          {description ? (
            <MarkdownPreviewLight value={description} />
          ) : (
            <Typography color="text.secondary" sx={{ textAlign: "center" }}>{Locale.label("mobile.plans.noContent")}</Typography>
          )}
        </Box>
      );
    }

    return (
      <Box sx={{ p: 4, textAlign: "center" }}>
        <Typography color="text.secondary">{Locale.label("mobile.plans.previewNotAvailable")}</Typography>
      </Box>
    );
  }

  switch (mediaType || previewMediaType(url)) {
    case "video":
      return (
        <Box sx={{ width: "100%", display: "flex", justifyContent: "center", bgcolor: "black" }}>
          <video controls autoPlay={false} style={{ maxWidth: "100%", maxHeight: "70vh" }} src={url}>
            {Locale.label("mobile.plans.videoUnsupported")}
          </video>
        </Box>
      );

    case "audio":
      return (
        <Box sx={{ width: "100%", p: 2 }}>
          <audio controls preload="metadata" style={{ width: "100%" }} src={url}>
            {Locale.label("mobile.plans.audioUnsupported")}
          </audio>
        </Box>
      );

    case "iframe":
      return <PreviewFrame url={url} title={title || Locale.label("mobile.plans.contentPreview")} />;

    case "text":
      return (
        <Box sx={{ p: 3 }}>
          {description ? (
            <MarkdownPreviewLight value={description} />
          ) : (
            <Typography color="text.secondary" sx={{ textAlign: "center" }}>{Locale.label("mobile.plans.noTextContent")}</Typography>
          )}
        </Box>
      );

    case "image":
    default:
      return (
        <Box sx={{ width: "100%", display: "flex", justifyContent: "center", p: 2 }}>
          <img src={url} alt={title || Locale.label("mobile.plans.preview")} style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain" }} />
        </Box>
      );
  }
};
