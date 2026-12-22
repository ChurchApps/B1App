"use client";

import React, { useContext } from "react";
import { usePathname } from "next/navigation";
import { Box, Button, Skeleton } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import UserContext from "@/context/UserContext";
import { BlogFooterEmbed } from "@/components/BlogFooterEmbed";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { PostInterface } from "@/helpers/interfaces";
import { PageHead, Plate, PlateSection, QuietEmpty } from "../kit";
import { PostBody, postMeta } from "../NewsCard";

interface Props {
  id: string;
  config: ConfigurationInterface;
}

// One blog post opened from Home or All news, by slug.
export const PostDetail = ({ id, config }: Props) => {
  const churchId = config?.church?.id;
  const pathname = usePathname();
  const userId = useContext(UserContext)?.user?.id;
  const { data = null, isLoading } = useQuery<PostInterface | null>({
    queryKey: ["news-post", churchId, id, userId || ""],
    queryFn: async () => {
      try {
        const path = `/posts/public/${churchId}/slug/${encodeURIComponent(id)}`;
        const data = userId ? await ApiHelper.get(path, "ContentApi") : await ApiHelper.getAnonymous(path, "ContentApi");
        return data?.id || data?.restricted ? data : null;
      } catch { return null; }
    },
    enabled: !!churchId && !!id,
    staleTime: 5 * 60 * 1000
  });

  if (data?.restricted) {
    return (
      <Box sx={{ pb: "24px" }}>
        <PageHead title={Locale.label(userId ? "blogPage.noAccess" : "blogPage.membersOnly")}>
          {!userId && (
            <Button variant="contained" href={`/mobile/login?returnUrl=${encodeURIComponent(pathname || "/mobile/news")}`} data-testid="news-sign-in">
              {Locale.label("mobile.components.signIn")}
            </Button>
          )}
        </PageHead>
      </Box>
    );
  }

  const post = data;
  return (
    <Box sx={{ pb: "24px" }}>
      <PageHead title={post?.title || (isLoading ? " " : Locale.label("mobile.news.notFound"))} lede={post ? postMeta(post) : undefined} />
      <Plate>
        <PlateSection>
          {isLoading && <Skeleton variant="rectangular" sx={{ width: "100%", aspectRatio: "16 / 9", height: "auto", borderRadius: "8px" }} />}
          {!isLoading && !post && <QuietEmpty>{Locale.label("mobile.news.notFound")}</QuietEmpty>}
          {post && <PostBody post={post} byline={false} />}
          {/* The website's "Below Every Post" code (a newsletter sign-up, comments), only when the church ticked "Also show in the app". */}
          {post && config.blogFooterInApp && config.blogFooterHtml && (
            <Box data-testid="news-post-footer" sx={{ mt: "20px", maxWidth: "100%", overflowX: "auto", "& iframe, & img": { maxWidth: "100%" } }}>
              <BlogFooterEmbed key={post.id} html={config.blogFooterHtml} />
            </Box>
          )}
        </PlateSection>
      </Plate>
    </Box>
  );
};
