import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Box, Container, Typography } from "@mui/material";
import { Metadata } from "next";
import { DefaultPageWrapper } from "@/app/[sdSlug]/(public)/[pageSlug]/components/DefaultPageWrapper";
import { DateText, Label } from "@/components/ClientText";
import { Theme } from "@/components/Theme";
import { BlogArticle } from "@/components/BlogArticle";
import { RestrictedPost } from "@/components/RestrictedPost";
import { BlogFooterEmbed } from "@/components/BlogFooterEmbed";
import { BlogPostingJsonLd } from "@/components/seo/BlogPostingJsonLd";
import { ConfigHelper, EnvironmentHelper } from "@/helpers";
import { formatPostDate, postExcerpt } from "@/helpers/blogPost";
import { publicOrigin } from "@/helpers/siteOrigin";
import { ConfigurationInterface, fetchCached, fetchCachedOrNull } from "@/helpers/ConfigHelper";
import type { PostInterface } from "@/helpers/interfaces";
import { MetaHelper } from "@/helpers/MetaHelper";

type PageParams = Promise<{ sdSlug: string; postSlug: string }>;

const loadSharedData = cache((sdSlug: string, postSlug: string) => {
  EnvironmentHelper.init();
  return loadData(sdSlug, postSlug);
});

const loadData = async (sdSlug: string, postSlug: string) => {
  const config: ConfigurationInterface = await ConfigHelper.load(sdSlug, "website");
  // The Api answers {} for a post that doesn't exist. Let a failed request throw: calling it "not found" would tell
  // search engines to drop the page.
  const post = await fetchCachedOrNull<PostInterface>("/posts/public/" + config.church.id + "/slug/" + postSlug, "ContentApi", sdSlug);
  let related: PostInterface[] = [];
  if (post?.id && post.category) {
    try {
      const sameCategory = await fetchCached<PostInterface[]>("/posts/public/" + config.church.id + "?category=" + encodeURIComponent(post.category || "") + "&pageSize=4", "ContentApi", sdSlug);
      related = (Array.isArray(sameCategory) ? sameCategory : []).filter((p) => p.id !== post.id).slice(0, 3);
    } catch { related = []; }
  }
  return { config, post, related };
};

const getBaseUrl = (sdSlug: string) => publicOrigin(sdSlug);

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { sdSlug, postSlug } = await params;
  const { config, post } = await loadSharedData(sdSlug, postSlug);
  if (post?.restricted) return { ...MetaHelper.getMetaData(config.church.name, "", undefined, config.appearance), robots: { index: false, follow: true } };
  if (!post?.id) return MetaHelper.getMetaData(config.church.name, "", undefined, config.appearance);
  const appearance = post.photoUrl ? { ...config.appearance, ogImage: post.photoUrl } : config.appearance;
  return MetaHelper.getMetaData(post.title + " - " + config.church.name, postExcerpt(post), undefined, appearance);
}

export default async function BlogPostPage({ params }: { params: PageParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug, postSlug } = await params;
  const { config, post, related } = await loadSharedData(sdSlug, postSlug);
  const region = (config.appearance as { region?: string })?.region;
  // The server reads posts anonymously; a signed-in member's browser loads the restricted post itself.
  if (post?.restricted) {
    return (
      <>
        <Theme config={config} />
        <DefaultPageWrapper config={config}>
          <Container maxWidth="md" sx={{ py: { xs: 4, md: 7 } }}>
            <div id="mainContent">
              <RestrictedPost config={config} slug={postSlug} region={region} />
            </div>
          </Container>
        </DefaultPageWrapper>
      </>
    );
  }
  if (!post?.id) return notFound();

  const base = getBaseUrl(sdSlug);
  const url = base + "/blog/" + postSlug;

  return (
    <>
      <Theme config={config} />
      <BlogPostingJsonLd config={config} post={post} url={url} />
      <DefaultPageWrapper config={config}>
        <Container maxWidth="md" sx={{ py: { xs: 4, md: 7 } }}>
          <div id="mainContent">
            <BlogArticle post={post} region={region} />

            {config.blogFooterHtml && (
              <Box sx={{ maxWidth: 720, mx: "auto", mt: 6 }}>
                <BlogFooterEmbed key={post.id} html={config.blogFooterHtml} />
              </Box>
            )}

            {related.length > 0 && (
              <Box component="aside" sx={{ mt: 8, pt: 5, borderTop: "1px solid", borderColor: "divider" }}>
                <Typography component="h2" sx={{ textAlign: "center", textTransform: "uppercase", letterSpacing: "0.14em", fontSize: "0.75rem", fontWeight: 700, color: "text.secondary" }}>
                  <Label k="blogPage.moreIn" value={post.category || ""} />
                </Typography>
                <Box sx={{ mt: 3, display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", sm: "repeat(" + Math.min(related.length, 3) + ", 1fr)" } }}>
                  {related.map((r) => (
                    <Box key={r.id} sx={{ "&:hover img": { opacity: 0.9 }, "&:hover a": { textDecoration: "underline" } }}>
                      {r.photoUrl && (
                        <Link href={"/blog/" + r.slug}>
                          <Box component="img" src={r.photoUrl} alt={r.title || ""} sx={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 2, display: "block", transition: "opacity .15s" }} />
                        </Link>
                      )}
                      <Typography variant="subtitle1" sx={{ mt: 1.5, fontWeight: 600, lineHeight: 1.3 }}>
                        <Link href={"/blog/" + r.slug} style={{ textDecoration: "none", color: "inherit" }}>{r.title}</Link>
                      </Typography>
                      {r.publishDate && <Typography variant="caption" color="text.secondary"><DateText value={r.publishDate} text={formatPostDate(r.publishDate, region)} region={region} /></Typography>}
                    </Box>
                  ))}
                </Box>
              </Box>
            )}
          </div>
        </Container>
      </DefaultPageWrapper>
    </>
  );
}
