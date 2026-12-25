"use client";

import { Icon } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import type { LinkInterface } from "@churchapps/helpers";
import { linkId, linkTarget } from "../helpers/dashboardLinks";
import { linkTypeToIcon, mobileTheme } from "./mobileTheme";
import { Row, RowList } from "./kit";

const iconSx = { color: mobileTheme.colors.textSecondary, flex: "none" };

export const ChurchLinkList = ({ links, onVisit }: { links: LinkInterface[]; onVisit: (id: string) => void }) => (
  <RowList>
    {links.map((link) => {
      const target = linkTarget(link);
      if (!target) return null;
      const id = linkId(link);
      return (
        <Row
          key={id}
          href={target.href}
          onClick={() => onVisit(id)}
          leading={<Icon sx={{ ...iconSx, fontSize: 22 }}>{linkTypeToIcon(link.linkType, link.icon)}</Icon>}
          title={link.text}
          chevron={!target.external}
          trailing={target.external ? <OpenInNewIcon sx={{ ...iconSx, fontSize: 18 }} /> : undefined}
          {...(target.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        />
      );
    })}
  </RowList>
);
