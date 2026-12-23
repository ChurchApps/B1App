"use client";

import React, { useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Avatar, Box, Button, IconButton, Skeleton, Typography } from "@mui/material";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ViewListIcon from "@mui/icons-material/ViewList";
import { ApiHelper, ArrayHelper, CurrencyHelper, DateHelper, Locale, PersonHelper } from "@churchapps/apphelper";
import { useQuery } from "@tanstack/react-query";
import type { AssignmentInterface, DonationInterface, PersonInterface, PlanInterface, PositionInterface, TaskInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import { getFirstDayOfWeek } from "@/helpers/firstDayOfWeek";
import { mobileTheme } from "../mobileTheme";
import { expandMonthEvents, expandUpcomingEvents, upcomingKindMeta, type UpcomingKind } from "../HomeTeasers";
import { MonthGrid, eventDayKeys, isoDate, startOfMonth } from "../MonthGrid";
import { memberGivingYearLimit } from "../../helpers/givingYears";
import { attendanceSubtitle, attendanceTitle, useMyAttendance, useMyCards, useMyFormSubmissions, useMyGroups, useMyRegistrations, useMyTasks } from "../../helpers/myRecords";
import { formatRelative, deriveNotificationUrl, getInitials } from "../util";
import type { EventRow } from "../group/GroupCalendarTab";
import { MyTaskSheet, TaskRow } from "./CardSheet";
import { BackVerb, BigNumber, Eyebrow, PageHead, Pill, PillRow, Plate, PlateSection, QuietEmpty, RecordLayout, Row, RowList, StatusBadge, TextLink, useSliceView, ViewToggle } from "../kit";
import { householdRoleLabel, membershipStatusLabel } from "@/helpers/valueLabels";

interface Props {
  config: ConfigurationInterface;
}

interface UpcomingItem {
  kind: UpcomingKind;
  date: Date;
  end?: Date;
  title: string;
  subtitle?: string;
  href: string;
  key: string;
  photoUrl?: string;
  allDay?: boolean;
}

interface PlanTime {
  planId?: string;
  startTime?: string | Date;
  teams?: string;
}

interface NotificationItem {
  id?: string;
  message?: string;
  timeSent?: string | Date;
  contentType?: string;
  contentId?: string;
  triggeredByPersonId?: string;
}

interface HouseholdMember extends PersonInterface {
  householdRole?: string;
}

const TEASER_COUNT = 3;

type UpcomingMode = "list" | "month";
const UPCOMING_MODE_KEY = "b1-me-upcoming-view";

export const MePage = ({ config }: Props) => {
  const tc = mobileTheme.colors;
  const context = useContext(UserContext);
  const [view, setView] = useSliceView();
  const loggedIn = !!context?.user?.firstName;
  const personId = context?.person?.id || context?.userChurch?.person?.id;
  const givingEnabled = !!personId;
  const [upcomingMode, setUpcomingMode] = useState<UpcomingMode>("list");
  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<string>(() => isoDate(new Date()));

  useEffect(() => {
    try {
      const saved = localStorage.getItem(UPCOMING_MODE_KEY);
      if (saved === "month" || saved === "list") setUpcomingMode(saved);
    } catch { /* storage blocked — keep list view */ }
  }, []);

  const changeUpcomingMode = (mode: UpcomingMode) => {
    setUpcomingMode(mode);
    try { localStorage.setItem(UPCOMING_MODE_KEY, mode); } catch { /* storage blocked */ }
  };

  const { data: assignments = [], isLoading: assignmentsLoading } = useQuery<AssignmentInterface[]>({
    queryKey: ["/assignments/my", "DoingApi", context?.user?.id],
    queryFn: async () => {
      const data = await ApiHelper.get("/assignments/my", "DoingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn,
    staleTime: 5 * 60 * 1000
  });

  const positionIds = useMemo(() => [...ArrayHelper.getUniqueValues(assignments, "positionId")].sort(), [assignments]);
  const positionIdsKey = positionIds.join(",");

  const { data: positions = [] } = useQuery<PositionInterface[]>({
    queryKey: ["/positions/ids", "DoingApi", positionIdsKey],
    queryFn: async () => {
      const data = await ApiHelper.get("/positions/ids?ids=" + positionIdsKey, "DoingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn && positionIds.length > 0,
    staleTime: 10 * 60 * 1000
  });

  const planIds = useMemo(() => [...ArrayHelper.getUniqueValues(positions, "planId")].sort(), [positions]);
  const planIdsKey = planIds.join(",");

  const { data: plans = [] } = useQuery<PlanInterface[]>({
    queryKey: ["/plans/ids", "DoingApi", planIdsKey],
    queryFn: async () => {
      const data = await ApiHelper.get("/plans/ids?ids=" + planIdsKey, "DoingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn && planIds.length > 0,
    staleTime: 10 * 60 * 1000
  });

  // Plans store only a date; the service times carry the hour.
  const { data: planTimes = [] } = useQuery<PlanTime[]>({
    queryKey: ["/times/plans", "DoingApi", planIdsKey],
    queryFn: async () => {
      const data = await ApiHelper.get("/times/plans?planIds=" + planIdsKey, "DoingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn && planIds.length > 0,
    staleTime: 10 * 60 * 1000
  });

  const { data: registrations = [], isLoading: registrationsLoading } = useMyRegistrations(personId, loggedIn);

  const { data: timeline = [], isLoading: timelineLoading } = useQuery<EventRow[]>({
    queryKey: ["/events/timeline"],
    queryFn: async () => {
      const data = await ApiHelper.get("/events/timeline", "ContentApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn,
    staleTime: 60 * 1000
  });

  const { data: bookingCatalog = { rooms: [], resources: [] } } = useQuery<{ rooms: unknown[]; resources: unknown[] }>({
    queryKey: ["me-booking-catalog"],
    queryFn: async () => {
      const [rooms, resources] = await Promise.all([
        ApiHelper.get("/rooms", "ContentApi").catch((): unknown[] => []),
        ApiHelper.get("/resources", "ContentApi").catch((): unknown[] => [])
      ]);
      return { rooms: Array.isArray(rooms) ? rooms : [], resources: Array.isArray(resources) ? resources : [] };
    },
    enabled: loggedIn,
    staleTime: 5 * 60 * 1000
  });
  const hasBookingCatalog = (bookingCatalog.rooms.length + bookingCatalog.resources.length) > 0;

  const { data: notifications = [] } = useQuery<NotificationItem[]>({
    queryKey: ["notifications", context?.user?.id],
    queryFn: async () => {
      const data = await ApiHelper.get("/notifications/my", "MessagingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn,
    staleTime: 60 * 1000
  });

  // Same keys and fetchers as ProfileEditPage / GroupsPage / DonatePage so the caches are shared.
  const { data: serverPerson } = useQuery<PersonInterface>({
    queryKey: ["person", personId],
    queryFn: () => ApiHelper.get("/people/" + personId, "MembershipApi"),
    enabled: loggedIn && !!personId
  });
  const householdId = serverPerson?.householdId;

  const { data: household = [] } = useQuery<HouseholdMember[]>({
    queryKey: ["household", householdId],
    queryFn: async () => {
      const data = await ApiHelper.get(`/people/household/${householdId}`, "MembershipApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn && !!householdId
  });

  const { data: groups = [] } = useMyGroups(loggedIn, context?.user?.id);
  const { data: myCards = [] } = useMyCards(loggedIn);
  const { data: myTasks = [] } = useMyTasks(personId, loggedIn);
  const [openTask, setOpenTask] = useState<TaskInterface | null>(null);
  const { data: formSubmissions = [], isLoading: formsLoading } = useMyFormSubmissions(loggedIn);
  const { data: attendance = [], isLoading: attendanceLoading } = useMyAttendance(loggedIn);

  const { data: donations = [] } = useQuery<DonationInterface[]>({
    queryKey: ["donations", personId],
    queryFn: async () => {
      const data = await ApiHelper.get("/donations/my", "GivingApi");
      return Array.isArray(data) ? data : [];
    },
    enabled: loggedIn && givingEnabled
  });

  // Serving and registrations on any date; the list and the month grid each cut what they need.
  const fixedItems = useMemo<UpcomingItem[]>(() => {
    const items: UpcomingItem[] = [];

    assignments.forEach((a) => {
      if ((a.status || "").toLowerCase() === "declined") return;
      const position = positions.find((p) => p.id === a.positionId);
      if (!position) return;
      const plan = plans.find((p) => p.id === position.planId);
      if (!plan?.serviceDate) return;
      const serviceDate = DateHelper.toDate(plan.serviceDate);
      const category = position.categoryName || "";
      const times = planTimes
        .filter((t) => t.planId === plan.id && t.startTime)
        .map((t) => ({ start: new Date(t.startTime as string | Date), teams: (t.teams || "").split(",").map((s) => s.trim()) }))
        .sort((x, y) => x.start.getTime() - y.start.getTime());
      const time = times.find((t) => category && t.teams.includes(category)) || times[0];
      const date = time ? time.start : serviceDate;
      items.push({ kind: "serving", date, allDay: !time, title: plan.name || Locale.label("mobile.me.serving"), subtitle: position.name, href: `/mobile/plans/${plan.id}`, key: `serv-${a.id}` });
    });

    registrations.forEach((r) => {
      const start = r.event?.start;
      if (!start) return;
      const date = new Date(start);
      if (isNaN(date.getTime()) || r.status === "cancelled") return;
      items.push({ kind: "registration", date, title: r.event?.title || Locale.label("mobile.me.registration"), href: "/mobile/registrations", key: `reg-${r.id}`, photoUrl: r.event?.photoUrl || undefined });
    });
    return items;
  }, [assignments, positions, plans, planTimes, registrations]);

  const upcoming = useMemo<UpcomingItem[]>(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const items = fixedItems.filter((i) => i.date >= (i.kind === "serving" ? startOfToday : now));

    // Expand recurring group events across the next few months, keep future occurrences.
    expandUpcomingEvents(timeline, now).forEach((e) => items.push({ kind: "event", ...e }));

    items.sort((a, b) => a.date.getTime() - b.date.getTime());
    return items.slice(0, 12);
  }, [fixedItems, timeline]);

  // Month grid: everything in the viewed month, past days included and without the list's 12-item cap.
  const monthItemsByDate = useMemo<Record<string, UpcomingItem[]>>(() => {
    const items: UpcomingItem[] = fixedItems.filter((i) => i.date.getFullYear() === currentMonth.getFullYear() && i.date.getMonth() === currentMonth.getMonth());
    expandMonthEvents(timeline, currentMonth).forEach((e) => items.push({ kind: "event", ...e }));
    items.sort((a, b) => a.date.getTime() - b.date.getTime());
    const map: Record<string, UpcomingItem[]> = {};
    items.forEach((i) => {
      // A multi-day event shows on every day it covers.
      const keys = i.kind === "event" ? eventDayKeys(i.date, i.end, currentMonth) : [isoDate(i.date)];
      keys.forEach((key) => {
        if (!map[key]) map[key] = [];
        map[key].push(i);
      });
    });
    return map;
  }, [fixedItems, timeline, currentMonth]);

  const recentNotifications = useMemo(() => (notifications || []).slice(0, 2), [notifications]);

  const givingThisYear = useMemo(() => {
    const year = new Date().getFullYear();
    const gifts = donations.filter((d) => d.donationDate && DateHelper.toDate(d.donationDate).getFullYear() === year);
    const currencies = new Set(gifts.map((d) => (d.currency || "usd").toLowerCase()));
    // Mixed currencies can't be summed without the exchange table, so only the count is shown then.
    const total = currencies.size === 1 ? gifts.reduce((sum, d) => sum + Number(d.fund?.amount ?? d.amount ?? 0), 0) : null;
    return { year, count: gifts.length, total, currency: [...currencies][0] || "usd" };
  }, [donations]);

  const attendedLast90 = useMemo(() => {
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    return attendance.filter((r) => r.visitDate && new Date(r.visitDate).getTime() >= cutoff).length;
  }, [attendance]);

  const otherHousehold = household.filter((h) => h.id !== personId);
  const activeRegistrations = registrations.filter((r) => r.status !== "cancelled").length;
  const stillLoading = assignmentsLoading || registrationsLoading || timelineLoading;

  if (!loggedIn) {
    const returnUrl = typeof window !== "undefined" ? encodeURIComponent(window.location.pathname) : "";
    return (
      <PageHead title={Locale.label("mobile.me.signInTitle")} lede={Locale.label("mobile.me.signInBody")}>
        <Button variant="contained" href={returnUrl ? `/mobile/login?returnUrl=${returnUrl}` : "/mobile/login"}>
          {Locale.label("mobile.components.signIn")}
        </Button>
      </PageHead>
    );
  }

  const renderItem = (item: UpcomingItem) => (
    <Row
      key={item.key}
      href={item.href}
      data-testid={`me-item-${item.kind}`}
      leading={item.photoUrl ? <Box component="img" src={item.photoUrl} alt="" loading="lazy" data-testid="me-item-photo" sx={{ width: 64, height: 36, objectFit: "cover", borderRadius: "6px", flexShrink: 0, display: "block" }} /> : undefined}
      title={item.title}
      subtitle={`${item.allDay ? DateHelper.prettyDate(item.date) : DateHelper.prettyDateTime(item.date)}${item.subtitle ? ` · ${item.subtitle}` : ""}`}
      trailing={<StatusBadge tone={upcomingKindMeta[item.kind].tone}>{Locale.label(upcomingKindMeta[item.kind].label)}</StatusBadge>}
    />
  );

  const upcomingList = (items: UpcomingItem[]) => {
    if (stillLoading) return [0, 1, 2].map((i) => <Skeleton key={i} variant="text" height={44} />);
    if (items.length === 0) return <QuietEmpty>{Locale.label("mobile.me.nothingUpcoming")}</QuietEmpty>;
    return <RowList>{items.map(renderItem)}</RowList>;
  };

  const handleSubscribe = async () => {
    const contentApi = EnvironmentHelper.Common?.ContentApi || "";
    if (!contentApi) return;
    const feed = await ApiHelper.get("/events/subscribe/mine", "ContentApi").catch((): null => null);
    if (!feed?.token) return;
    const httpsUrl = `${contentApi}/events/subscribe?churchId=${feed.churchId}&personId=${feed.personId}&token=${encodeURIComponent(feed.token)}`;
    const webcalUrl = httpsUrl.replace(/^https?:\/\//, "webcal://");
    try {
      window.location.href = webcalUrl;
    } catch {
      window.open(httpsUrl, "_blank", "noopener,noreferrer");
    }
  };

  if (view === "upcoming") {
    const shiftMonth = (delta: number) => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
    const selectedItems = monthItemsByDate[selected] || [];
    return (
      <Box sx={{ pb: "24px" }}>
        <BackVerb label={Locale.label("mobile.me.backToMe")} onClick={() => setView("")} />
        <Plate>
          <PlateSection
            title={Locale.label("mobile.me.upcoming")}
            action={(
              <Box data-testid="me-upcoming-toggle">
                <ViewToggle
                  label={Locale.label("mobile.me.upcoming")}
                  value={upcomingMode}
                  onChange={changeUpcomingMode}
                  options={[
                    { value: "list", label: Locale.label("mobile.group.list"), icon: <ViewListIcon /> },
                    { value: "month", label: Locale.label("mobile.group.calendar"), icon: <CalendarMonthIcon /> }
                  ]}
                />
              </Box>
            )}
          >
            {upcomingMode === "list" ? upcomingList(upcoming) : (
              <>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <Typography component="h2" data-testid="me-month-title" sx={{ fontSize: 17, lineHeight: "24px", fontWeight: 600, color: tc.text }}>
                    {currentMonth.toLocaleDateString(DateHelper.locale, { month: "long", year: "numeric" })}
                  </Typography>
                  <Box sx={{ display: "flex", mr: "-8px" }}>
                    <IconButton onClick={() => shiftMonth(-1)} aria-label={Locale.label("mobile.group.previousMonth")} sx={{ color: tc.text }}><ChevronLeftIcon /></IconButton>
                    <IconButton onClick={() => shiftMonth(1)} aria-label={Locale.label("mobile.group.nextMonth")} sx={{ color: tc.text }}><ChevronRightIcon /></IconButton>
                  </Box>
                </Box>
                <MonthGrid month={currentMonth} eventDays={monthItemsByDate} selected={selected} onSelect={setSelected} firstDayOfWeek={getFirstDayOfWeek(config?.church)} />
                <Box data-testid="me-selected-day" sx={{ mt: "16px" }}>
                  <Eyebrow component="h3">{new Date(selected + "T00:00:00").toLocaleDateString(DateHelper.locale, { weekday: "short", month: "short", day: "numeric" })}</Eyebrow>
                  {stillLoading
                    ? [0, 1].map((i) => <Skeleton key={i} variant="text" height={44} />)
                    : selectedItems.length === 0
                      ? <QuietEmpty sx={{ mt: "8px" }}>{Locale.label("mobile.group.noEventsToday")}</QuietEmpty>
                      : <RowList>{selectedItems.map(renderItem)}</RowList>}
                </Box>
              </>
            )}
          </PlateSection>
          <PlateSection>
            <TextLink data-testid="me-subscribe" onClick={handleSubscribe}>{Locale.label("mobile.group.subscribe")}</TextLink>
            <Typography sx={{ fontSize: 13.5, lineHeight: "19px", color: tc.textSecondary, mt: "4px" }}>{Locale.label("mobile.me.subscribeHint")}</Typography>
          </PlateSection>
        </Plate>
      </Box>
    );
  }

  const name = context?.person?.name?.display || [context?.user?.firstName, context?.user?.lastName].filter(Boolean).join(" ");
  const photoUrl = context?.person?.photo ? PersonHelper.getPhotoUrl(context.person) : undefined;
  const membership = serverPerson?.membershipStatus || context?.person?.membershipStatus;

  const identity = (
    <Box sx={{ px: { xs: "16px", md: 0 } }}>
      <Avatar src={photoUrl} alt={name} sx={{ width: 72, height: 72, bgcolor: tc.chip, color: tc.onChip, fontSize: 26, fontWeight: 600 }}>
        {getInitials({ name: { first: context?.user?.firstName, last: context?.user?.lastName } })}
      </Avatar>
      <PageHead title={name} lede={membershipStatusLabel(membership) || undefined} sx={{ px: 0, pt: "14px" }}>
        <Button variant="contained" component={Link} href="/mobile/profileEdit" data-testid="me-shortcut-profileEdit">
          {Locale.label("mobile.components.editProfile")}
        </Button>
        <Button variant="outlined" component={Link} href="/mobile/notificationPrefs" startIcon={<SettingsOutlinedIcon />} data-testid="me-shortcut-notificationPrefs">
          {Locale.label("mobile.me.settings")}
        </Button>
      </PageHead>
    </Box>
  );

  return (
    <Box sx={{ pb: "24px" }}>
      <RecordLayout identity={identity}>
        <Plate>
          <PlateSection title={Locale.label("mobile.me.upcoming")} action={upcoming.length > TEASER_COUNT ? <TextLink data-testid="me-upcoming-all" onClick={() => setView("upcoming")}>{Locale.label("mobile.me.allUpcoming")}</TextLink> : undefined}>
            {upcomingList(upcoming.slice(0, TEASER_COUNT))}
          </PlateSection>

          {myCards.length > 0 && (
            <PlateSection data-testid="me-cards-section" title={Locale.label("mobile.me.myCards")} action={myCards.length > TEASER_COUNT ? <TextLink href="/mobile/myTasks" data-testid="me-cards-all">{Locale.label("mobile.me.allCards")}</TextLink> : undefined}>
              <RowList>{myCards.slice(0, TEASER_COUNT).map((t) => <TaskRow key={t.id} task={t} onOpen={setOpenTask} />)}</RowList>
            </PlateSection>
          )}

          {myTasks.length > 0 && (
            <PlateSection data-testid="me-tasks-section" title={Locale.label("mobile.me.myTasks")} action={myTasks.length > TEASER_COUNT ? <TextLink href="/mobile/myTasks" data-testid="me-tasks-all">{Locale.label("mobile.me.allTasks")}</TextLink> : undefined}>
              <RowList>{myTasks.slice(0, TEASER_COUNT).map((t) => <TaskRow key={t.id} task={t} onOpen={setOpenTask} />)}</RowList>
            </PlateSection>
          )}

          {otherHousehold.length > 0 && (
            <PlateSection title={Locale.label("mobile.screens.tabHousehold")} action={<TextLink href="/mobile/profileEdit">{Locale.label("mobile.screens.tabManage")}</TextLink>}>
              <PillRow>
                {otherHousehold.map((h) => (
                  <Pill key={h.id} href={`/mobile/community/${h.id}`} qualifier={h.householdRole ? `· ${householdRoleLabel(h.householdRole)}` : undefined}>
                    {h.name?.display || Locale.label("mobile.components.unknown")}
                  </Pill>
                ))}
              </PillRow>
            </PlateSection>
          )}

          <PlateSection title={Locale.label("mobile.screenTitles.myGroups")} action={<TextLink href="/mobile/groups">{Locale.label("mobile.me.allGroups")}</TextLink>}>
            {groups.length === 0
              ? <QuietEmpty>{Locale.label("mobile.me.noGroups")}</QuietEmpty>
              : (
                <PillRow>
                  {groups.slice(0, 8).map((g) => <Pill key={g.id} href={`/mobile/groups/${g.id}`}>{g.name}</Pill>)}
                </PillRow>
              )}
          </PlateSection>

          {givingEnabled && memberGivingYearLimit(config?.appearance as Record<string, unknown>) >= givingThisYear.year && (
            <PlateSection title={Locale.label("mobile.screenTitles.donation")} action={<TextLink href="/mobile/donate" data-testid="me-shortcut-donate">{Locale.label("mobile.screens.tabHistory")}</TextLink>}>
              {givingThisYear.count === 0
                ? <QuietEmpty>{Locale.label("mobile.me.noGiftsThisYear").replace("{}", String(givingThisYear.year))}</QuietEmpty>
                : (
                  <BigNumber caption={Locale.label(givingThisYear.count === 1 ? "mobile.me.givenThisYearOne" : "mobile.me.givenThisYear").replace("{0}", String(givingThisYear.year)).replace("{1}", String(givingThisYear.count))}>
                    {givingThisYear.total !== null ? CurrencyHelper.formatCurrencyWithLocale(givingThisYear.total, givingThisYear.currency) : givingThisYear.count}
                  </BigNumber>
                )}
            </PlateSection>
          )}

          <PlateSection title={Locale.label("mobile.me.myForms")} action={<TextLink href="/mobile/myForms" data-testid="me-shortcut-myForms">{Locale.label("mobile.me.allForms")}</TextLink>}>
            {formsLoading
              ? [0, 1].map((i) => <Skeleton key={i} variant="text" height={44} />)
              : formSubmissions.length === 0
                ? <QuietEmpty>{Locale.label("mobile.me.noForms")}</QuietEmpty>
                : (
                  <RowList>
                    {formSubmissions.slice(0, TEASER_COUNT).map((s) => (
                      <Row key={s.id} href="/mobile/myForms" data-testid="me-form-row" title={s.form?.name || Locale.label("mobile.me.form")} subtitle={s.submissionDate ? DateHelper.prettyDate(new Date(s.submissionDate)) : undefined} />
                    ))}
                  </RowList>
                )}
          </PlateSection>

          <PlateSection title={Locale.label("mobile.me.myAttendance")} action={<TextLink href="/mobile/myAttendance" data-testid="me-shortcut-myAttendance">{Locale.label("mobile.screens.tabHistory")}</TextLink>}>
            {attendanceLoading
              ? [0, 1].map((i) => <Skeleton key={i} variant="text" height={44} />)
              : attendance.length === 0
                ? <QuietEmpty>{Locale.label("mobile.me.noAttendance")}</QuietEmpty>
                : (
                  <>
                    <Typography sx={{ fontSize: 15, color: tc.text }}>
                      {Locale.label(attendedLast90 === 1 ? "mobile.me.attendedLast90One" : "mobile.me.attendedLast90").replace("{}", String(attendedLast90))}
                    </Typography>
                    <RowList>
                      {attendance.slice(0, TEASER_COUNT).map((r, idx) => (
                        <Row key={idx} href="/mobile/myAttendance" data-testid="me-attendance-row" title={attendanceTitle(r, groups)} subtitle={attendanceSubtitle(r, groups)} />
                      ))}
                    </RowList>
                  </>
                )}
          </PlateSection>

          <PlateSection title={Locale.label("mobile.me.requestsAndRegistrations")}>
            <Typography sx={{ fontSize: 15, color: tc.text }}>
              {Locale.label(activeRegistrations === 1 ? "mobile.me.registrationCountOne" : "mobile.me.registrationCount").replace("{}", String(activeRegistrations))}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", mt: "8px" }}>
              <TextLink href="/mobile/registrations" data-testid="me-shortcut-registrations">{Locale.label("mobile.screenTitles.registrations")}</TextLink>
              {hasBookingCatalog && <TextLink href="/mobile/myRequests" data-testid="me-shortcut-myRequests">{Locale.label("mobile.me.myRequests")}</TextLink>}
              {hasBookingCatalog && <TextLink href="/mobile/requestEvent" data-testid="me-shortcut-requestEvent">{Locale.label("mobile.me.requestEvent")}</TextLink>}
            </Box>
          </PlateSection>

          <PlateSection title={Locale.label("mobile.inbox.title")} action={<TextLink href="/mobile/notifications">{Locale.label("mobile.me.openInbox")}</TextLink>}>
            {recentNotifications.length === 0
              ? <QuietEmpty>{Locale.label("mobile.components.noNotifications")}</QuietEmpty>
              : (
                <RowList>
                  {recentNotifications.map((n, idx) => {
                    const href = deriveNotificationUrl(n);
                    return <Row key={n.id || `n-${idx}`} href={href} title={n.message || ""} subtitle={formatRelative(n.timeSent)} />;
                  })}
                </RowList>
              )}
            <Box sx={{ mt: "8px" }}>
              <TextLink href="/mobile/messages" data-testid="me-shortcut-messages">{Locale.label("mobile.screenTitles.messages")}</TextLink>
            </Box>
          </PlateSection>
        </Plate>
      </RecordLayout>
      <MyTaskSheet task={openTask} onClose={() => setOpenTask(null)} />
    </Box>
  );
};

export default MePage;
