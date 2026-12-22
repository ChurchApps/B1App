"use client";

import React, { useEffect, useState } from "react";
import { Box, Divider, Stack, Typography } from "@mui/material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { BlogPostCard } from "@/components/BlogPostCard";
import { isRestrictedPost } from "@/helpers/blogPost";
import type { PostInterface } from "@/helpers/interfaces";
import { useHydrateSession } from "@/app/[sdSlug]/mobile/hooks/useHydrateSession";

interface Props {
  churchId: string;
  category?: string;
  tag?: string;
  region?: string;
}

// The Api's largest page, so newer public posts don't push the members' ones out.
const PAGE_SIZE = 50;

// The server list is anonymous and cached, so posts kept to members or staff are added here for whoever may read them.
export function MemberPosts({ churchId, category, tag, region }: Props) {
  const status = useHydrateSession();
  const [posts, setPosts] = useState<PostInterface[]>([]);

  useEffect(() => {
    setPosts([]);
    if (status !== "ready") return;
    let cancelled = false;
    const qs = new URLSearchParams({ pageSize: String(PAGE_SIZE) });
    if (category) qs.set("category", category);
    if (tag) qs.set("tag", tag);
    ApiHelper.get("/posts/public/" + churchId + "?" + qs.toString(), "ContentApi")
      .then((data: PostInterface[]) => { if (!cancelled) setPosts((Array.isArray(data) ? data : []).filter(isRestrictedPost)); })
      .catch(() => { /* the public list still shows */ });
    return () => { cancelled = true; };
  }, [status, churchId, category, tag]);

  if (posts.length === 0) return null;

  return (
    <Box component="section" data-testid="member-posts" sx={{ mt: 5, pb: 4, borderBottom: "1px solid", borderColor: "divider" }}>
      <Typography variant="h5" component="h2" sx={{ fontWeight: 700, mb: 3 }}>{Locale.label("blogPage.forMembers", "For members")}</Typography>
      <Stack divider={<Divider />} spacing={4}>
        {posts.map((post) => <BlogPostCard key={post.id} post={post} region={region} heading="h3" />)}
      </Stack>
    </Box>
  );
}
