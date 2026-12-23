import { GuestRegister } from "@/components";
import { Label } from "@/components/ClientText";
import { Theme } from "@/components/Theme";
import { DefaultPageWrapper } from "@/app/[sdSlug]/(public)/[pageSlug]/components/DefaultPageWrapper";
import { ConfigHelper, EnvironmentHelper } from "@/helpers";
import { MetaHelper } from "@/helpers/MetaHelper";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { Container, Typography } from "@mui/material";
import { Metadata } from "next";

type PageParams = Promise<{ sdSlug: string }>;

export const dynamic = "force-dynamic";

const loadSharedData = (sdSlug: string) => {
  EnvironmentHelper.init();
  return loadData(sdSlug);
};

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { sdSlug } = await params;
  const props = await loadSharedData(sdSlug);
  const metadata = MetaHelper.getMetaData(Locale.label("guestRegister.metaTitle") + " - " + props.config.church.name, Locale.label("guestRegister.metaDescription"), undefined, props.config.appearance);
  // Every church has this URL; until guest sign-up is on, it only says that it is off.
  if (!props.enabled) metadata.robots = { index: false, follow: true };
  return metadata;
}

const loadData = async (sdSlug: string) => {
  const config = await ConfigHelper.load(sdSlug);
  const publicSettings: Record<string, string> = await ApiHelper.getAnonymous("/settings/public/" + config.church.id, "MembershipApi");
  const enabled = publicSettings?.enableQRGuestRegistration === "true";
  const imageUrl: string = publicSettings?.guestRegistrationImage || "";
  return { config, enabled, imageUrl };
};

export default async function GuestRegisterPage({ params }: { params: PageParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug } = await params;
  const { config, enabled, imageUrl } = await loadSharedData(sdSlug);

  return (
    <>
      <Theme config={config} />
      <DefaultPageWrapper config={config}>
        <Container maxWidth="sm" sx={{ paddingTop: 4, paddingBottom: 4 }}>
          {enabled
            ? <GuestRegister churchId={config.church.id || ""} imageUrl={imageUrl} />
            : <Typography variant="h6" component="h1" sx={{ textAlign: "center", color: "text.secondary", paddingTop: 8 }}>
              <Label k="guestRegister.notEnabled" />
            </Typography>
          }
        </Container>
      </DefaultPageWrapper>
    </>
  );
}
