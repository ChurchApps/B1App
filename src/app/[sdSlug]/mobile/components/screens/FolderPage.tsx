"use client";

import { useContext, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Box } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { ChurchLinkList } from "../ChurchLinkList";
import { PageHead, Plate, PlateSection, QuietEmpty } from "../kit";
import { ScreenSkeleton } from "../ScreenSkeleton";
import { PhotoTile, linkPhoto } from "../DashboardPage";
import { useNavigationLinks } from "../../hooks/useConfig";
import { useViewCounts } from "../../hooks/useEngagementSort";
import { LINK_VIEW_COUNTS_KEY, linkId, linkTarget } from "../../helpers/dashboardLinks";

interface Props {
  config: ConfigurationInterface;
}

// A Folder tab's screen: each tab inside it with a photo as a full-width banner, then the tabs without one as More-style rows.
export const FolderPage = ({ config }: Props) => {
  const context = useContext(UserContext);
  const params = useSearchParams();
  const folderId = params?.get("id") || "";
  const { allLinks, folderChildren, isLoading } = useNavigationLinks(config?.church?.id, context?.userChurch);
  const folder = allLinks.find((link) => link.id === folderId && link.linkType === "folder");
  const children = useMemo(() => folderChildren(folder?.id).filter((link) => linkTarget(link)), [folderChildren, folder]);
  const { increment } = useViewCounts(LINK_VIEW_COUNTS_KEY);
  const title = folder?.text || params?.get("title") || "";

  if (isLoading) return <ScreenSkeleton />;

  const withPhoto = children.filter((l) => linkPhoto(l));
  const withoutPhoto = children.filter((l) => !linkPhoto(l));

  return (
    <Box>
      <PageHead title={title} />
      <Plate>
        <PlateSection>
          {children.length === 0 ? (
            <QuietEmpty>{Locale.label("mobile.folder.empty")}</QuietEmpty>
          ) : (
            <>
              {withPhoto.length > 0 && (
                <Box data-testid="folder-tile-grid" sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {withPhoto.map((l) => <PhotoTile key={linkId(l)} link={l} wide />)}
                </Box>
              )}
              {withoutPhoto.length > 0 && (
                <Box sx={{ mt: withPhoto.length > 0 ? 1 : 0 }}>
                  <ChurchLinkList links={withoutPhoto} onVisit={increment} />
                </Box>
              )}
            </>
          )}
        </PlateSection>
      </Plate>
    </Box>
  );
};
