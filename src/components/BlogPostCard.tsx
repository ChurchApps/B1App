import React from "react";
import Link from "next/link";
import { Box, Chip, Typography } from "@mui/material";
import LockIcon from "@mui/icons-material/Lock";
import { DateText, Label } from "@/components/ClientText";
import { formatPostDate, isRestrictedPost, postExcerpt } from "@/helpers/blogPost";
import type { PostInterface } from "@/helpers/interfaces";

interface Props {
  post: PostInterface;
  region?: string;
  heading?: "h2" | "h3";
}

// One post in the website's blog list. prefetch={false} on the category link: see blog/page.tsx.
export function BlogPostCard({ post, region, heading = "h2" }: Props) {
  return (
    <Box component="article" sx={{ display: "flex", gap: 3, flexDirection: { xs: "column", sm: "row" }, "&:hover img": { opacity: 0.9 } }}>
      {post.photoUrl && (
        <Link href={"/blog/" + post.slug} style={{ flexShrink: 0 }}>
          <Box component="img" src={post.photoUrl} alt={post.title || ""} sx={{ width: { xs: "100%", sm: 260 }, aspectRatio: "16/9", objectFit: "cover", borderRadius: 2, display: "block", transition: "opacity .15s" }} />
        </Link>
      )}
      <Box sx={{ minWidth: 0 }}>
        {post.category && (
          <Link href={"/blog?category=" + encodeURIComponent(post.category)} prefetch={false} style={{ textDecoration: "none" }}>
            <Typography component="span" sx={{ textTransform: "uppercase", letterSpacing: "0.14em", fontSize: "0.7rem", fontWeight: 700, color: "primary.main" }}>
              {post.category}
            </Typography>
          </Link>
        )}
        {isRestrictedPost(post) && (
          <Chip data-testid="post-visibility-chip" size="small" variant="outlined" icon={<LockIcon />} label={<Label k={"blogPage." + post.visibility} />} sx={{ ml: post.category ? 1.5 : 0 }} />
        )}
        <Typography variant="h5" component={heading} sx={{ mt: 0.5, fontWeight: 600, lineHeight: 1.25, "& a": { textDecoration: "none", color: "inherit" }, "& a:hover": { textDecoration: "underline" } }}>
          <Link href={"/blog/" + post.slug}>{post.title}</Link>
        </Typography>
        {(post.authorName || post.publishDate) && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            {post.authorName && <Label k="blogPage.byAuthor" value={post.authorName} />}
            {post.authorName && post.publishDate && " · "}
            <DateText value={post.publishDate} text={formatPostDate(post.publishDate, region)} region={region} />
          </Typography>
        )}
        {postExcerpt(post) && <Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>{postExcerpt(post)}</Typography>}
      </Box>
    </Box>
  );
}
