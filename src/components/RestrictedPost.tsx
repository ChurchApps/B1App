"use client";

import React, { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Icon, Typography } from "@mui/material";
import { usePathname } from "next/navigation";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { BlogArticle } from "@/components/BlogArticle";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { UrlHelper } from "@/helpers";
import type { PostInterface } from "@/helpers/interfaces";
import { useHydrateSession } from "@/app/[sdSlug]/mobile/hooks/useHydrateSession";

interface Props {
  config: ConfigurationInterface;
  slug: string;
  region?: string;
}

type State = "loading" | "gate" | "content" | "denied";

// A blog post kept to members or staff, opened by link. Same flow as RestrictedPage.
export function RestrictedPost({ config, slug, region }: Props) {
  const status = useHydrateSession();
  const pathname = usePathname();
  const [state, setState] = useState<State>("loading");
  const [post, setPost] = useState<PostInterface | null>(null);

  useEffect(() => {
    if (status === "anonymous" || status === "error") { setState("gate"); return; }
    if (status !== "ready") { setState("loading"); return; }
    let cancelled = false;
    ApiHelper.get("/posts/public/" + config.church.id + "/slug/" + slug, "ContentApi")
      .then((data: PostInterface | null) => {
        if (cancelled) return;
        if (!data?.id || data.restricted) { setState("denied"); return; }
        setPost(data);
        setState("content");
      })
      .catch(() => { if (!cancelled) setState("denied"); });
    return () => { cancelled = true; };
  }, [status, config.church.id, slug]);

  if (state === "content" && post) return <BlogArticle post={post} region={region} />;

  const message = (icon: string, title: string, body?: React.ReactNode) => (
    <Box sx={{ maxWidth: 520, mx: "auto", my: 8, px: 3, textAlign: "center" }}>
      <Icon sx={{ fontSize: 64, color: "text.secondary", mb: 2 }}>{icon}</Icon>
      <Typography variant="h5" component="h1" sx={{ fontWeight: 600, mb: 1 }}>{title}</Typography>
      {body}
    </Box>
  );

  if (state === "gate") {
    const loginHref = "/login?returnUrl=" + encodeURIComponent(UrlHelper.getReturnUrl(pathname, config.keyName));
    return message("lock", Locale.label("blogPage.membersOnly", "This post is for church members"), ( <Button variant="contained" href={loginHref} sx={{ mt: 2 }} data-testid="restricted-login-button">{Locale.label("login.login", "Login")}</Button>
    ));
  }

  if (state === "denied") return message("block", Locale.label("blogPage.noAccess", "You don't have access to this post"));

  return (
    <Box sx={{ display: "flex", justifyContent: "center", my: 10 }}>
      <CircularProgress />
    </Box>
  );
}
