import React, { cache } from "react";
import { PageLayout, Theme } from "@/components";
import { ChurchJsonLd } from "@/components/seo/ChurchJsonLd";
import { EventJsonLd } from "@/components/seo/EventJsonLd";
import { SermonVideoJsonLd } from "@/components/seo/SermonVideoJsonLd";
import { Locale } from "@churchapps/apphelper";
import { ConfigHelper, EnvironmentHelper, PageInterface } from "@/helpers";
import { ConfigurationInterface, fetchCachedOrNull } from "@/helpers/ConfigHelper";
import { MetaHelper } from "@/helpers/MetaHelper";
import { Metadata } from "next";
import "@/styles/vendor/animations.css";
import { Animate } from "@churchapps/apphelper/website";
import { VotdPage } from "./components/VotdPage";
import { BiblePage } from "./components/BiblePage";
import { StreamPage } from "./components/StreamPage";
import { DefaultPageWrapper } from "./components/DefaultPageWrapper";
import { notFound, permanentRedirect } from "next/navigation";
import { SermonsPage } from "./components/SermonsPage";
import { DonatePage } from "./components/DonatePage";
import { RestrictedPage } from "@/components/RestrictedPage";
import { resolveRedirect } from "@/helpers/RedirectHelper";
import { pageTreePath } from "@/helpers/pageTreePath";

const VIRTUAL_PAGE_SLUGS = ["votd", "bible", "donate", "stream", "sermons"];

type PageParams = Promise<{ sdSlug: string; pageSlug: string; }>

// cache() shares one load between generateMetadata and the page render.
const loadSharedData = cache(async (sdSlug:string, pageSlug:string) => {
  await EnvironmentHelper.initServerSide();
  return loadData(sdSlug, pageSlug);
});

export async function generateMetadata({ params }: {params:PageParams}): Promise<Metadata> {
  const { sdSlug, pageSlug } = await params;
  const props = await loadSharedData(sdSlug, pageSlug);
  let title = props.pageData.title;
  if (!title) {
    switch (pageSlug) {
      case "votd": title = Locale.label("pageSlug.verseOfTheDay"); break;
      case "bible": title = Locale.label("pageSlug.bible"); break;
      case "sermons": title = Locale.label("pageSlug.sermons"); break;
      case "donate": title = Locale.label("pageSlug.donate"); break;
      case "stream": title = Locale.label("pageSlug.liveStream"); break;
    }
  }
  const churchName = props.config.church.name;
  const description = props.pageData?.metaDescription || title || churchName;
  const metadata = MetaHelper.getMetaData(title ? title + " - " + churchName : churchName, description, undefined, props.config.appearance);
  // A members-only page shows visitors the same sign-in gate on every such URL, so keep it out of search results.
  if (props.pageData?.restricted) metadata.robots = { index: false, follow: true };
  return metadata;
}

const loadData = async (sdSlug:string, pageSlug:string) => {
  const config: ConfigurationInterface = await ConfigHelper.load(sdSlug, "website");
  const treePath = pageTreePath(config.church?.id, pageSlug, config.siteId);
  if (!treePath) notFound();
  const pageData = await fetchCachedOrNull<PageInterface>(treePath, "ContentApi", sdSlug);
  return { pageData: pageData || ({} as PageInterface), config };
};

export default async function Home({ params }: { params: PageParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug, pageSlug } = await params;
  const { pageData, config } = await loadSharedData(sdSlug, pageSlug);

  // A redirect the church saved wins over the built-in virtual pages, but not over a CMS page.
  // A page the visitor can't see comes back as { restricted } with no url; it is still a CMS page.
  const restricted = !!pageData?.restricted;
  if (!pageData?.url && !restricted) {
    const to = await resolveRedirect(config.church.id || "", sdSlug, "/" + pageSlug);
    if (to) permanentRedirect(to);
    if (!VIRTUAL_PAGE_SLUGS.includes(pageSlug)) return notFound();
  }

  if (restricted) {
    return (
      <>
        <Theme config={config} />
        <DefaultPageWrapper config={config}>
          <RestrictedPage config={config} pageUrl={pageSlug} siteId={config.siteId} />
        </DefaultPageWrapper>
      </>
    );
  }

  const getPageContent = () => {
    let result = <PageLayout config={config} pageData={pageData} />;

    if (!pageData?.url) {
      switch (pageSlug) {
        case "votd": result = wrapDefaultPage(<VotdPage churchName={(config.appearance as Record<string, string> | undefined)?.mobileVotdChurchName === "true" ? config.church?.name : undefined} />); break;
        case "bible": result = wrapDefaultPage(<BiblePage />); break;
        case "donate": result = wrapDefaultPage(<DonatePage config={config} />); break;
        case "stream": result = wrapDefaultPage(<StreamPage config={config} />); break;
        case "sermons": result = wrapDefaultPage(<SermonsPage config={config} title={Locale.label("pageSlug.sermons")} />); break;
        default: return notFound();
      }
    }
    return result;
  };

  const wrapDefaultPage = (content: React.ReactElement) => <DefaultPageWrapper config={config}>
    {content}
  </DefaultPageWrapper>;

  return (
    <>
      <Theme config={config} />
      <ChurchJsonLd config={config} />
      <EventJsonLd config={config} pageData={pageData} sdSlug={sdSlug} />
      <SermonVideoJsonLd config={config} pageData={pageData} sdSlug={sdSlug} sermonsPage={!pageData?.url && pageSlug === "sermons"} />
      {getPageContent()}
      <Animate />
    </>
  );
}
