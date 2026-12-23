import { DefaultPageWrapper } from "@/app/[sdSlug]/(public)/[pageSlug]/components/DefaultPageWrapper";
import { GroupList } from "@/components/groups/GroupList";
import { Label } from "@/components/ClientText";
import { Theme } from "@/components/Theme";
import { ConfigHelper, EnvironmentHelper } from "@/helpers";

import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { MetaHelper } from "@/helpers/MetaHelper";
import { Locale } from "@churchapps/apphelper";
import { Container } from "@mui/material";
import { Metadata } from "next";

type PageParams = Promise<{ sdSlug: string; label: string; }>

const loadSharedData = (sdSlug: string) => {
  EnvironmentHelper.init();
  return loadData(sdSlug);
};

const getTitleCase = (words: string) => words
  .toLowerCase()
  .split(" ")
  .map(word => word.charAt(0).toUpperCase() + word.slice(1))
  .join(" ");

const getDisplayLabel = (label: string) => getTitleCase(label.replace(/-/g, " "));

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { sdSlug, label } = await params;
  const props = await loadSharedData(sdSlug);
  return MetaHelper.getMetaData(getDisplayLabel(label) + " " + Locale.label("groupsPage.groupsHeading") + " - " + props.config.church.name, "", undefined, props.config.appearance);
}

const loadData = async (sdSlug:string) => {
  const config: ConfigurationInterface = await ConfigHelper.load(sdSlug, "website");
  return { config };
};


export default async function GroupPage({ params }: { params: PageParams }) {
  await EnvironmentHelper.initServerSide();
  const { sdSlug, label } = await params;
  const { config } = await loadSharedData(sdSlug);

  let searchLabel = label;
  try { searchLabel = decodeURIComponent(label); } catch { /* keep the raw segment */ }
  const displayLabel = getDisplayLabel(label);


  return (
    <>
      <Theme config={config} />
      <DefaultPageWrapper config={config}>

        <Container>
          <div id="mainContent">
            <h1>{displayLabel} <Label k="groupsPage.groupsHeading" /></h1>
            <GroupList churchId={config.church.id || ""} label={searchLabel} />
          </div>
        </Container>
      </DefaultPageWrapper>
    </>
  );
}
