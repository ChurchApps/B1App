"use client";

import React from "react";
import { Box, Typography } from "@mui/material";
import LockIcon from "@mui/icons-material/Lock";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Locale } from "@churchapps/apphelper";
import { MarkdownPreviewLight } from "@churchapps/apphelper/markdown";
import { BlogFooterEmbed } from "@/components/BlogFooterEmbed";
import { isRestrictedPost } from "@/helpers/blogPost";
import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { PostInterface } from "@/helpers/interfaces";
import { mobileTheme } from "./mobileTheme";
import { cssUrl, formatDate } from "./util";
import { Sheet, TextLink } from "./kit";

const tc = mobileTheme.colors;

export const postMeta = (post: PostInterface) => [post.authorName, formatDate(post.publishDate)].filter(Boolean).join(" · ");

// A Home "News" slide: the post photo with its title and date over a gradient, like the photo tiles.
export const NewsCard = ({ post, onOpen, "data-testid": testId }: { post: PostInterface; onOpen: (post: PostInterface) => void; "data-testid"?: string }) => (
  <Box
    component="button"
    type="button"
    data-testid={testId}
    onClick={() => onOpen(post)}
    sx={{
      position: "relative",
      width: "100%",
      aspectRatio: "16 / 9",
      borderRadius: "10px",
      overflow: "hidden",
      border: 0,
      p: 0,
      display: "block",
      textAlign: "left",
      cursor: "pointer",
      background: `${cssUrl(post.photoUrl)} center / cover no-repeat, ${mobileTheme.colorWash}`,
      "&:active": { transform: "scale(0.985)" },
      transition: "transform 120ms ease"
    }}
  >
    {isRestrictedPost(post) && (
      <Box component="span" data-testid="post-visibility-chip" sx={{ position: "absolute", top: "10px", right: "10px", display: "inline-flex", alignItems: "center", gap: "4px", px: "8px", py: "3px", borderRadius: "999px", bgcolor: "rgba(7,14,27,0.72)", color: "#FFFFFF", fontSize: 12, fontWeight: 600, lineHeight: "16px" }}>
        <LockIcon sx={{ fontSize: 13 }} />{Locale.label(`blogPage.${post.visibility}`)}
      </Box>
    )}
    <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, pt: 4, pb: "10px", px: "12px", background: "linear-gradient(transparent, rgba(7,14,27,0.78))" }}>
      <Typography sx={{ color: "#FFFFFF", fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>{post.title}</Typography>
      {post.publishDate && <Typography sx={{ color: "rgba(255,255,255,0.85)", fontSize: 12.5, mt: "2px" }}>{formatDate(post.publishDate, "short")}</Typography>}
    </Box>
  </Box>
);

// The full post: photo, byline, markdown body, the same post on the church website, and the website's
// "Below Every Post" code (a newsletter sign-up, comments) when the church ticked "Also show in the app".
export const PostBody = ({ post, config, byline = true }: { post: PostInterface; config: ConfigurationInterface; byline?: boolean }) => {
  // The church's Custom JavaScript runs once in the app layout, before posts load. RefTagger
  // only scans the page it loaded on, so ask it to tag this post's verses.
  React.useEffect(() => {
    (window as Window & { refTagger?: { tag?: () => void } }).refTagger?.tag?.();
  }, [post.content]);

  return (
    <Box data-testid="news-post-body">
      {post.photoUrl && <Box component="img" src={post.photoUrl} alt="" sx={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: "8px", display: "block", mb: "12px" }} />}
      {byline && postMeta(post) && <Typography sx={{ fontSize: 13.5, color: tc.textSecondary, mb: "12px" }}>{postMeta(post)}</Typography>}
      {post.content && <Box sx={{ color: tc.text, fontSize: 15, "& img": { maxWidth: "100%" } }}><MarkdownPreviewLight value={post.content} /></Box>}
      {post.slug && (
        <TextLink href={`/blog/${post.slug}`} target="_blank" rel="noopener" sx={{ display: "inline-flex", alignItems: "center", gap: "4px", mt: "12px" }}>
          {Locale.label("mobile.news.viewOnWebsite")}<OpenInNewIcon sx={{ fontSize: 16 }} />
        </TextLink>
      )}
      {config?.blogFooterInApp && config.blogFooterHtml && (
        <Box data-testid="news-post-footer" sx={{ mt: "20px", maxWidth: "100%", overflowX: "auto", "& iframe, & img": { maxWidth: "100%" } }}>
          <BlogFooterEmbed key={post.id} html={config.blogFooterHtml} />
        </Box>
      )}
    </Box>
  );
};

export const PostSheet = ({ post, config, onClose }: { post: PostInterface | null; config: ConfigurationInterface; onClose: () => void }) => (
  <Sheet open={!!post} onClose={onClose} title={post?.title || ""}>
    {post && <PostBody post={post} config={config} />}
  </Sheet>
);
