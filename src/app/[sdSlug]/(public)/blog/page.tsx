import React from "react";
import Link from "next/link";
import { Box, Chip, Container, Divider, Stack, Typography } from "@mui/material";
import { Metadata } from "next";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { DefaultPageWrapper } from "@/app/[sdSlug]/(public)/[pageSlug]/components/DefaultPageWrapper";
import { Label } from "@/components/ClientText";
import { Theme } from "@/components/Theme";
import { BlogPostCard } from "@/components/BlogPostCard";
import { MemberPosts } from "@/components/MemberPosts";
import { ChurchJsonLd } from "@/components/seo/ChurchJsonLd";
import { ConfigHelper, EnvironmentHelper } from "@/helpers";
import { publicOrigin } from "@/helpers/siteOrigin";
import { ConfigurationInterface, fetchCached } from "@/helpers/ConfigHelper";
import type { PostInterface } from "@/helpers/interfaces";
import { MetaHelper } from "@/helpers/MetaHelper";

type PageParams = Promise<{ sdSlug: string }>;
type SearchParams = Promise<{ page?: string; category?: string; tag?: string }>;

const PAGE_SIZE = 10;

const getBaseUrl = (sdSlug: string) => publicOrigin(sdSlug);

// The category, tag and pager links only change the search params. With Next's default prefetch the production
// router reuses the prefetched entry for the same page and shows the unfiltered list under the new URL until a
// reload (dev never prefetches, so it only shows on a production build); prefetch={false} makes each click fetch.
const buildQuery = (params: { page?: number; category?: string; tag?: string }) => {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.category) qs.set("category", params.category);
  if (params.tag) qs.set("tag", params.tag);
  const s = qs.toString();
  return s ? "/blog?" + s : "/blog";
};

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { sdSlug } = await params;
  await EnvironmentHelper.initServerSide();
  const config: ConfigurationInterface = await ConfigHelper.load(sdSlug, "website");
  const base = getBaseUrl(sdSlug);
  const contentApi = ApiHelper.getConfig("ContentApi")?.url;
  const metadata = MetaHelper.getMetaData(Locale.label("blogPage.blog") + " | " + config.church.name, "", undefined, config.appearance);
  if (contentApi) {
    const rssUrl = contentApi + "/posts/rss/" + config.church.id + "?siteUrl=" + encodeURIComponent(base);
    metadata.alternates = { types: { "application/rss+xml": rssUrl } };
  }
  return metadata;
}

const loadData = async (sdSlug: string, page: number, category?: string, tag?: string) => {
  const config: ConfigurationInterface = await ConfigHelper.load(sdSlug, "website");
  const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (category) qs.set("category", category);
  if (tag) qs.set("tag", tag);
  let posts: PostInterface[] = [];
  try {
    posts = await fetchCached<PostInterface[]>("/posts/public/" + config.church.id + "?" + qs.toString(), "ContentApi", sdSlug);
  } catch { posts = []; }
  let categories: string[] = [];
  try {
    categories = await fetchCached<string[]>("/posts/public/" + config.church.id + "/categories", "ContentApi", sdSlug);
  } catch { categories = []; }
  return { config, posts: Array.isArray(posts) ? posts : [], categories: Array.isArray(categories) ? categories : [] };
};

export default async function BlogListPage({ params, searchParams }: { params: PageParams; searchParams: SearchParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug } = await params;
  const { page: pageParam, category, tag } = await searchParams;
  const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
  const { config, posts, categories } = await loadData(sdSlug, page, category, tag);
  const region = (config.appearance as { region?: string })?.region;

  const activeFilter = category || tag;

  return (
    <>
      <Theme config={config} />
      <ChurchJsonLd config={config} />
      <DefaultPageWrapper config={config}>
        <Container maxWidth="md" sx={{ py: { xs: 4, md: 7 } }}>
          <div id="mainContent">
            <Box component="header" sx={{ textAlign: "center" }}>
              {activeFilter && (
                <Typography component="span" sx={{ textTransform: "uppercase", letterSpacing: "0.14em", fontSize: "0.75rem", fontWeight: 700, color: "primary.main" }}>
                  <Label k={category ? "blogPage.category" : "blogPage.tag"} />
                </Typography>
              )}
              <Typography variant="h3" component="h1" sx={{ mt: activeFilter ? 1.5 : 0, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.01em", fontSize: { xs: "2rem", md: "2.75rem" } }}>
                {activeFilter || <Label k="blogPage.blog" />}
              </Typography>
              {activeFilter && (
                <Typography sx={{ mt: 1.5, fontSize: "0.95rem" }}>
                  <Link href="/blog" prefetch={false}>&larr; <Label k="blogPage.allPosts" /></Link>
                </Typography>
              )}
              <Box sx={{ width: 40, height: 3, borderRadius: 2, backgroundColor: "primary.main", mx: "auto", mt: 3 }} />
            </Box>

            {categories.length > 0 && (
              <Box sx={{ mt: 4, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 1 }}>
                {categories.map((c) => (
                  <Link key={c} href={c === category ? "/blog" : buildQuery({ category: c })} prefetch={false} style={{ textDecoration: "none" }}>
                    <Chip size="small" label={c} clickable color={c === category ? "primary" : "default"} />
                  </Link>
                ))}
              </Box>
            )}

            {page === 1 && <MemberPosts churchId={config.church.id || ""} category={category} tag={tag} region={region} />}

            {posts.length === 0 ? (
              <Typography variant="body1" color="text.secondary" sx={{ py: 8, textAlign: "center" }}><Label k="blogPage.noPosts" /></Typography>
            ) : (
              <Stack divider={<Divider />} spacing={4} sx={{ mt: 5 }}>
                {posts.map((post) => (
                  <BlogPostCard key={post.id} post={post} region={region} />
                ))}
              </Stack>
            )}

            <Box sx={{ mt: 6, display: "flex", justifyContent: "space-between", fontSize: "0.9rem" }}>
              {page > 1
                ? <Link href={buildQuery({ page: page - 1, category, tag })} prefetch={false}>&larr; <Label k="blogPage.newerPosts" /></Link>
                : <span />}
              {posts.length === PAGE_SIZE
                ? <Link href={buildQuery({ page: page + 1, category, tag })} prefetch={false}><Label k="blogPage.olderPosts" /> &rarr;</Link>
                : <span />}
            </Box>
          </div>
        </Container>
      </DefaultPageWrapper>
    </>
  );
}
