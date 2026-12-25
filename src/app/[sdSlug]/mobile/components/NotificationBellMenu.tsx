"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Box, Popover, Skeleton } from "@mui/material";
import { Locale, type NotificationCounts } from "@churchapps/apphelper";
import { useQuery } from "@tanstack/react-query";
import { conversationHref, conversationQuery, notificationsQuery } from "../helpers/inbox";
import UserContext from "@/context/UserContext";
import { mobileTheme } from "./mobileTheme";
import { ConversationAvatar, NotificationRow } from "./InboxRows";
import { PlateSection, QuietEmpty, Row, RowList, StatusBadge, TextLink } from "./kit";

interface Props {
  anchorEl: HTMLElement | null;
  counts: NotificationCounts;
  onClose: () => void;
}

const PREVIEW_COUNT = 4;

export const NotificationBellMenu = ({ anchorEl, counts, onClose }: Props) => {
  const tc = mobileTheme.colors;
  const router = useRouter();
  const userContext = React.useContext(UserContext);
  const open = !!anchorEl;
  const { data: conversationsData, isError: conversationsFailed } = useQuery({
    ...conversationQuery(userContext?.person?.id),
    enabled: open
  });
  const { data: notificationsData, isError: notificationsFailed } = useQuery({
    ...notificationsQuery(userContext?.user?.id),
    enabled: open
  });

  const conversations = conversationsData ?? (conversationsFailed ? [] : null);
  const notifications = notificationsData ?? (notificationsFailed ? [] : null);

  const go = (path: string) => {
    onClose();
    router.push(path);
  };

  const skeletons = [0, 1].map((k) => <Skeleton key={k} variant="text" height={40} />);
  const unreadBadge = (n: number) => n > 0 ? <StatusBadge tone="pri">{Locale.label("mobile.inbox.newCount").replace("{}", String(n))}</StatusBadge> : null;
  const sectionTitle = (label: string, n: number) => <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>{label}{unreadBadge(n)}</Box>;
  const sectionSx = { px: "16px", py: "14px" };

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{
        paper: {
          sx: {
            width: 360,
            maxWidth: "calc(100vw - 16px)",
            mt: 0.5,
            bgcolor: tc.surface,
            backgroundImage: "none",
            border: `1px solid ${tc.border}`,
            borderRadius: "10px",
            boxShadow: mobileTheme.shadows.md,
            overflow: "hidden"
          }
        }
      }}
    >
      <Box sx={{ maxHeight: 440, overflowY: "auto", "& > section + section": { borderTop: `1px solid ${tc.border}` } }}>
        <PlateSection sx={sectionSx} title={sectionTitle(Locale.label("mobile.components.messages"), counts.pmCount)} action={<TextLink onClick={() => go("/mobile/messages/new")}>{Locale.label("mobile.components.newMessage")}</TextLink>}>
          {conversations === null && skeletons}
          {conversations !== null && conversations.length === 0 && <QuietEmpty>{Locale.label("mobile.components.noMessages")}</QuietEmpty>}
          {conversations !== null && conversations.length > 0 && (
            <RowList>
              {conversations.slice(0, PREVIEW_COUNT).map((c) => (
                <Row key={c.id} onClick={() => go(conversationHref(c))} leading={<ConversationAvatar conversation={c} />} title={c.personName} subtitle={c.preview || undefined} sx={{ minHeight: 48 }} />
              ))}
            </RowList>
          )}
        </PlateSection>
        <PlateSection sx={sectionSx} title={sectionTitle(Locale.label("mobile.components.notifications"), counts.notificationCount)}>
          {notifications === null && skeletons}
          {notifications !== null && notifications.length === 0 && <QuietEmpty>{Locale.label("mobile.components.noNotifications")}</QuietEmpty>}
          {notifications !== null && notifications.length > 0 && (
            <RowList>
              {notifications.slice(0, PREVIEW_COUNT).map((n, idx) => (
                <NotificationRow key={n.id || `n-${idx}`} notification={n} onClose={onClose} />
              ))}
            </RowList>
          )}
        </PlateSection>
      </Box>
      <Box sx={{ px: "16px", py: "12px", borderTop: `1px solid ${tc.border}`, textAlign: "center" }}>
        <TextLink onClick={() => go("/mobile/notifications")}>{Locale.label("mobile.inbox.seeAll")}</TextLink>
      </Box>
    </Popover>
  );
};
