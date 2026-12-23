import React from "react";
import Link from "next/link";
import { Box, Chip, Typography } from "@mui/material";
import { DateText, Label } from "@/components/ClientText";
import { MarkdownPreviewLight } from "@churchapps/apphelper/markdown";
import { formatPostDate } from "@/helpers/blogPost";
import type { PostInterface } from "@/helpers/interfaces";

// The post title is the page's h1, so a "# Heading" in the body becomes an h2.
// Lines inside a ``` or ~~~ fence are code, so a "# comment" there is left alone.
const demoteTopHeadings = (content: string) => {
  let fence: string | null = null;
  return content.split("\n").map((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && /^ {0,3}[`~]+\s*$/.test(line)) fence = null;
      return line;
    }
    if (marker) {
      fence = marker;
      return line;
    }
    return line.replace(/^#(?=\s)/, "##");
  }).join("\n");
};

interface Props {
  post: PostInterface;
  region?: string;
}

// A blog post's header, photo, body and tags; rendered by the server page and by RestrictedPost in the browser.
export function BlogArticle({ post, region }: Props) {
  const parsedTags = (typeof post.tags === "string" ? post.tags : "").split(",").map((t) => t.trim()).filter(Boolean);

  return (
    <>
      <Box component="header" sx={{ textAlign: "center", maxWidth: 720, mx: "auto" }}>
        <Link href={post.category ? "/blog?category=" + encodeURIComponent(post.category) : "/blog"} style={{ textDecoration: "none" }}>
          <Typography component="span" sx={{ textTransform: "uppercase", letterSpacing: "0.14em", fontSize: "0.75rem", fontWeight: 700, color: "primary.main" }}>
            {post.category || <Label k="blogPage.blog" />}
          </Typography>
        </Link>
        <Typography variant="h3" component="h1" sx={{ mt: 1.5, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.01em", textWrap: "balance", fontSize: { xs: "2rem", md: "2.75rem" } }}>
          {post.title}
        </Typography>
        {(post.authorName || post.publishDate) && (
          <Typography sx={{ mt: 2, color: "text.secondary", fontSize: "0.95rem" }}>
            {post.authorName && <Label k="blogPage.byAuthor" value={post.authorName} />}
            {post.authorName && post.publishDate && " · "}
            <DateText value={post.publishDate} text={formatPostDate(post.publishDate, region)} region={region} />
          </Typography>
        )}
        <Box sx={{ width: 40, height: 3, borderRadius: 2, backgroundColor: "primary.main", mx: "auto", mt: 3 }} />
      </Box>

      {post.photoUrl && (
        <Box component="img" src={post.photoUrl} alt={post.title || ""} sx={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 3, mt: 5, display: "block" }} />
      )}

      {post.content && (
        <Box sx={{
          maxWidth: 720,
          mx: "auto",
          mt: 5,
          fontSize: "1.0625rem",
          lineHeight: 1.75,
          "& p": { mt: 0, mb: 2.5 },
          "& h1, & h2, & h3, & h4": { mt: 4.5, mb: 1.5, lineHeight: 1.25 },
          "& img": { maxWidth: "100%", height: "auto", borderRadius: 2 },
          "& blockquote": { borderLeft: "3px solid", borderColor: "primary.main", pl: 2.5, mx: 0, my: 3, color: "text.secondary" },
          "& ul, & ol": { pl: 3, mb: 2.5 },
          "& li": { mb: 0.75 },
          "& hr": { border: 0, borderTop: "1px solid", borderColor: "divider", my: 4 }
        }}>
          <MarkdownPreviewLight value={demoteTopHeadings(post.content)} />
        </Box>
      )}

      {parsedTags.length > 0 && (
        <Box sx={{ maxWidth: 720, mx: "auto", mt: 5, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 1 }}>
          {parsedTags.map((t) => (
            <Link key={t} href={"/blog?tag=" + encodeURIComponent(t)} style={{ textDecoration: "none" }}>
              <Chip size="small" variant="outlined" label={t} clickable />
            </Link>
          ))}
        </Box>
      )}
    </>
  );
}
