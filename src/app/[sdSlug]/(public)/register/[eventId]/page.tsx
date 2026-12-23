import { EventRegister } from "@/components/registration/EventRegister";
import { Label } from "@/components/ClientText";
import { Theme } from "@/components/Theme";
import { DefaultPageWrapper } from "@/app/[sdSlug]/(public)/[pageSlug]/components/DefaultPageWrapper";
import { ConfigHelper, EnvironmentHelper } from "@/helpers";
import { MetaHelper } from "@/helpers/MetaHelper";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import type { EventInterface } from "@churchapps/helpers";
import { Container, Typography } from "@mui/material";
import { Metadata } from "next";
import { notFound } from "next/navigation";

type PageParams = Promise<{ sdSlug: string; eventId: string }>;

export const dynamic = "force-dynamic";

const loadSharedData = async (sdSlug: string, eventId: string) => {
  EnvironmentHelper.init();
  const config = await ConfigHelper.load(sdSlug);
  const event: EventInterface = await ApiHelper.getAnonymous("/events/public/" + config.church.id + "/" + eventId, "ContentApi");
  return { config, event };
};

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { sdSlug, eventId } = await params;
  const props = await loadSharedData(sdSlug, eventId);
  const title = props.event?.title ? Locale.label("register.metaRegister") + " - " + props.event.title : Locale.label("register.metaEventRegistration");
  return MetaHelper.getMetaData(title, Locale.label("register.metaEventRegistration"), undefined, props.config.appearance);
}

export default async function RegisterPage({ params }: { params: PageParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug, eventId } = await params;
  const { config, event } = await loadSharedData(sdSlug, eventId);
  if (!event?.id) return notFound();

  return (
    <>
      <Theme config={config} />
      <DefaultPageWrapper config={config}>
        <Container maxWidth="sm" sx={{ paddingTop: 4, paddingBottom: 4 }}>
          {event?.registrationEnabled
            ? <EventRegister churchId={config.church.id || ""} eventId={eventId} event={event} />
            : <Typography variant="h6" component="h1" sx={{ textAlign: "center", color: "text.secondary", paddingTop: 8 }}>
              <Label k="register.notAvailable" />
            </Typography>
          }
        </Container>
      </DefaultPageWrapper>
    </>
  );
}
