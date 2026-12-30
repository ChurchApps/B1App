import "material-icons/iconfont/filled.css";
import "react-activity/dist/Dots.css";
import "@/styles/vendor/pages.css";
import "@/styles/member.css";
import "@/styles/streaming.css";
import "@/styles/buttons.css";
import "@/styles/sidebar.css";
import "@/styles/master-detail.css";
import ClientLayout from "@/app/ClientLayout";
import { PwaRegister } from "../mobile/PwaRegister";
import { loadChurchAppearance } from "../mobile/loadChurchAppearance";
import { SiteWidgets } from "@/components/SiteWidgets";
import { SkipLink } from "@/components/SkipLink";
import { FramedLinkGuard } from "@/components/FramedLinkGuard";
import { ChurchAnalytics } from "@/components/ChurchAnalytics";
import { DocumentLanguage } from "@/components/DocumentLanguage";
import { ChurchDateLocale } from "@/components/ChurchDateLocale";
import { DateHelper } from "@churchapps/helpers";
import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import { ConfigHelper, fetchCached } from "@/helpers/ConfigHelper";
import { websitePrimaryColor } from "@/helpers/websitePalette";
import { isNoindexStage } from "@/helpers/noindexHost";
import type { Metadata } from "next";

type LayoutParams = Promise<{ sdSlug: string }>;

export const revalidate = 300;

export const viewport = { themeColor: "#ffffff" };

export async function generateMetadata(): Promise<Metadata> {
  if (isNoindexStage()) return { robots: { index: false, follow: false } };
  return {};
}

async function loadSiteSettings(sdSlug: string, churchId?: string): Promise<{ announcementRaw?: string; launcherRaw?: string; ga4MeasurementId?: string }> {
  if (!churchId) return {};
  EnvironmentHelper.init();
  try {
    const settings = await fetchCached<{ announcementBanner?: string; launcher?: string; ga4MeasurementId?: string }>("/settings/public/" + churchId, "ContentApi", sdSlug);
    return { announcementRaw: settings?.announcementBanner, launcherRaw: settings?.launcher, ga4MeasurementId: settings?.ga4MeasurementId };
  } catch {
    return {};
  }
}

export default async function PublicLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: LayoutParams;
}) {
  const { sdSlug } = await params;
  const { churchId, churchName, region } = await loadChurchAppearance(sdSlug);
  DateHelper.setLocale(region);
  const { announcementRaw, launcherRaw, ga4MeasurementId } = await loadSiteSettings(sdSlug, churchId);
  // Same cached config the pages load; an unknown church is left to the page's own notFound.
  const config = churchId ? await ConfigHelper.load(sdSlug, "website").catch(() => null) : null;
  const primaryColor = websitePrimaryColor(config?.globalStyles?.palette);

  const appTitle = (churchName && churchName.trim()) || sdSlug || "Church";
  const iconUrl = "/mobile/icon/192";
  const iconUrl512 = "/mobile/icon/512";

  return (
    <>
      <SkipLink />
      <SiteWidgets announcementRaw={announcementRaw} launcherRaw={launcherRaw} />
      <ChurchAnalytics measurementId={ga4MeasurementId} />
      <link rel="manifest" href={`/manifest.webmanifest?church=${encodeURIComponent(sdSlug)}`} />
      <link rel="apple-touch-icon" href={iconUrl} />
      <link rel="apple-touch-icon" sizes="192x192" href={iconUrl} />
      <link rel="apple-touch-icon" sizes="512x512" href={iconUrl512} />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content={appTitle} />
      <link rel="preconnect" href="https://content.churchapps.org" />
      <link rel="preconnect" href="https://content.lessons.church" />
      <link rel="preload" href="/locales/en.json?v=1" as="fetch" crossOrigin="anonymous" />
      <link rel="preload" href="/apphelper/locales/en.json" as="fetch" crossOrigin="anonymous" />
      <DocumentLanguage lang={region} />
      <PwaRegister />
      <FramedLinkGuard />
      <ChurchDateLocale region={region}><ClientLayout primaryColor={primaryColor}>{children}</ClientLayout></ChurchDateLocale>
    </>
  );
}
