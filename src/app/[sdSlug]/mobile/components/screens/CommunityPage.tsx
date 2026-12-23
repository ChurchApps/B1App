"use client";

import React, { useContext } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, Button, Skeleton, Typography } from "@mui/material";
import { ApiHelper, Locale, UserHelper } from "@churchapps/apphelper";
import { useQuery } from "@tanstack/react-query";
import { Permissions, type PersonInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { isActivePerson } from "@/helpers/activePeople";
import { buildDirectoryHouseholds, householdMatches, type DirectoryHousehold } from "@/helpers/directoryHouseholds";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { parseMembershipStatuses, resolveBaseStatus } from "@/helpers/MembershipStatuses";
import { mobileTheme } from "../mobileTheme";
import { LoadErrorAlert } from "../LoadErrorAlert";
import { HouseholdDetail } from "../details/HouseholdDetail";
import { BackVerb, Eyebrow, Highlight, PageHead, PersonAvatar, Plate, QuietEmpty, Row, RowList, SearchField, ViewToggle } from "../kit";
import { membershipStatusLabel } from "@/helpers/valueLabels";

interface Props {
  config?: ConfigurationInterface;
}

type DirectoryList = "people" | "households";

interface HouseholdSection {
  title: string;
  households: DirectoryHousehold[];
}

interface PeopleSection {
  title: string;
  people: PersonInterface[];
}

// Mirrors the Api gate (PersonController.canViewDirectory): statuses not listed here (Guest, Inactive) never pass,
// and the "Staff" tier (Admins Only) is out of every status's reach, so only People View gets in.
const STATUS_RANK: Record<string, number> = { staff: 3, member: 2, "regular attendee": 1, visitor: 0 };
const REQUIRED_RANK: Record<string, number> = { Staff: 4, Members: 2, "Regular Attendees": 1, Everyone: 0 };

export const CommunityPage = ({ config }: Props) => {
  const tc = mobileTheme.colors;
  const context = useContext(UserContext);
  const router = useRouter();
  const searchParams = useSearchParams();
  const loggedIn = !!context?.user?.firstName;
  const [searchText, setSearchText] = React.useState("");

  const churchId = UserHelper.currentUserChurch?.church?.id || config?.church?.id;
  const { data: publicSettings, isFetched: settingsFetched } = useQuery<Record<string, string>>({
    queryKey: ["publicSettings", churchId],
    queryFn: () => ApiHelper.get(`/settings/public/${churchId}`, "MembershipApi"),
    enabled: loggedIn && !!churchId
  });

  // A church's own status ranks as the built-in status it behaves like.
  const membershipStatus = resolveBaseStatus(context?.userChurch?.person?.membershipStatus, parseMembershipStatuses(publicSettings?.membershipStatuses)).toLowerCase();
  // Staff with People View see everyone in B1Admin, so the Api lets them past the directory setting too.
  const canViewPeople = loggedIn && UserHelper.checkAccess(Permissions.membershipApi.people.view);
  const canViewDirectory = canViewPeople || (loggedIn && (STATUS_RANK[membershipStatus as string] ?? -1) >= (REQUIRED_RANK[publicSettings?.directoryVisibility as string] ?? REQUIRED_RANK.Members));
  const settingsSettled = !loggedIn || !churchId || settingsFetched;

  const { data: serverPeople = null, isFetching, isError: peopleError, refetch: refetchPeople } = useQuery<PersonInterface[]>({
    queryKey: ["/people", "MembershipApi"],
    queryFn: async () => {
      const data = await ApiHelper.get("/people", "MembershipApi");
      const list = Array.isArray(data) ? (data as PersonInterface[]) : [];
      return Array.from(new Map(list.map((p) => [p.id, p])).values()).filter(isActivePerson);
    },
    enabled: canViewDirectory,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  });

  const people = canViewDirectory ? (isFetching && !serverPeople ? null : (serverPeople ?? null)) : [];

  const filteredPeople = React.useMemo<PersonInterface[] | null>(() => {
    if (people === null) return null;
    if (!searchText.trim()) return people;
    const needle = searchText.toLowerCase();
    return people.filter((p) => {
      const display = p.name?.display || `${p.name?.first || ""} ${p.name?.last || ""}`.trim();
      return display.toLowerCase().includes(needle);
    });
  }, [people, searchText]);

  const sections = React.useMemo<PeopleSection[]>(() => {
    if (!filteredPeople || filteredPeople.length === 0) return [];
    const otherLabel = Locale.label("mobile.screens.otherLetter");
    const groups: { [key: string]: PersonInterface[] } = {};

    filteredPeople.forEach((p) => {
      const lastRaw = (p.name?.last || "").trim();
      const firstRaw = (p.name?.first || "").trim();
      const displayRaw = (p.name?.display || "").trim();

      const sortName = lastRaw || displayRaw.split(" ").pop() || firstRaw;
      let letter = sortName ? sortName.charAt(0).toUpperCase() : otherLabel;

      if (!/^[A-Z]$/.test(letter)) letter = otherLabel;

      if (!groups[letter]) groups[letter] = [];
      groups[letter].push(p);
    });

    Object.keys(groups).forEach((letter) => {
      groups[letter].sort((a, b) => {
        const aLast = (a.name?.last || "").toLowerCase();
        const bLast = (b.name?.last || "").toLowerCase();
        if (aLast !== bLast) return aLast.localeCompare(bLast);
        const aFirst = (a.name?.first || "").toLowerCase();
        const bFirst = (b.name?.first || "").toLowerCase();
        return aFirst.localeCompare(bFirst);
      });
    });

    const letters = Object.keys(groups).sort((a, b) => {
      if (a === otherLabel) return 1;
      if (b === otherLabel) return -1;
      return a.localeCompare(b);
    });

    return letters.map((letter) => ({ title: letter, people: groups[letter] }));
  }, [filteredPeople]);

  // ?list= wins over the church's default, so Back returns to the list the member was using. A household opens as a
  // ?view= slice of this page: /mobile/community/{id} always means a person.
  const listParam = searchParams?.get("list");
  const defaultList: DirectoryList = publicSettings?.directoryDefaultView === "households" ? "households" : "people";
  const list: DirectoryList = listParam === "people" || listParam === "households" ? listParam : defaultList;
  const householdId = searchParams?.get("view") === "household" ? searchParams.get("household") : null;

  const households = React.useMemo(() => (people ? buildDirectoryHouseholds(people) : null), [people]);

  const householdSections = React.useMemo<HouseholdSection[]>(() => {
    const otherLabel = Locale.label("mobile.screens.otherLetter");
    const groups = new Map<string, DirectoryHousehold[]>();
    (households || []).filter((h) => householdMatches(h, searchText)).forEach((h) => {
      const initial = h.sortName.charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(initial) ? initial : otherLabel;
      groups.set(letter, [...(groups.get(letter) || []), h]);
    });
    return Array.from(groups, ([letter, items]) => ({ title: letter, households: items }))
      .sort((a, b) => Number(a.title === otherLabel) - Number(b.title === otherLabel) || a.title.localeCompare(b.title));
  }, [households, searchText]);

  const title = Locale.label("mobile.screenTitles.directory");

  if (settingsSettled && !canViewDirectory) {
    const returnUrl = typeof window !== "undefined" ? encodeURIComponent(window.location.pathname) : "";
    const loginHref = returnUrl ? `/mobile/login?returnUrl=${returnUrl}` : "/mobile/login";
    return (
      <Box>
        <PageHead title={title} />
        <Plate sx={{ px: { xs: "16px", md: "24px" }, py: "22px" }}>
          <Typography component="h2" sx={{ fontSize: 17, fontWeight: 650, color: tc.text }}>
            {Locale.label(loggedIn ? "mobile.screens.membersOnly" : "mobile.details.signInRequired")}
          </Typography>
          <QuietEmpty sx={{ mt: "4px" }}>
            {Locale.label(loggedIn ? "mobile.screens.directoryMembersBody" : "mobile.screens.directorySignInBody")}
          </QuietEmpty>
          {!loggedIn && (
            <Button variant="contained" sx={{ mt: "16px" }} onClick={() => { window.location.href = loginHref; }}>
              {Locale.label("mobile.components.signIn")}
            </Button>
          )}
        </Plate>
      </Box>
    );
  }

  const renderRow = (p: PersonInterface) => {
    const display = p.name?.display || [p.name?.first, p.name?.last].filter(Boolean).join(" ") || Locale.label("mobile.components.unknown");
    return (
      <Row
        key={p.id}
        href={`/mobile/community/${p.id}`}
        leading={<PersonAvatar person={p} />}
        title={<Highlight text={display} term={searchText} />}
        subtitle={membershipStatusLabel((p as { membershipStatus?: string }).membershipStatus) || undefined}
        chevron
      />
    );
  };

  const renderHousehold = (h: DirectoryHousehold) => (
    <Row
      key={h.id}
      href={`/mobile/community?list=households&view=household&household=${encodeURIComponent(h.id)}`}
      leading={<PersonAvatar person={h.photoPerson} />}
      title={<Highlight text={h.name || Locale.label("mobile.components.unknown")} term={searchText} />}
      subtitle={h.others.length > 0 ? <Highlight text={h.others.join(", ")} term={searchText} /> : undefined}
      chevron
    />
  );

  const openHousehold = householdId ? households?.find((h) => h.id === householdId) : undefined;
  if (householdId && (openHousehold || households)) {
    return (
      <Box>
        <BackVerb label={title} href="/mobile/community?list=households" />
        {openHousehold
          ? <HouseholdDetail household={openHousehold} />
          : <PageHead title={Locale.label("mobile.community.householdNotFound")} />}
      </Box>
    );
  }

  const showHouseholds = list === "households";
  // Without ?list= the church's default isn't known until its settings load.
  const loading = filteredPeople === null || (!listParam && !settingsSettled);
  const shownSections = showHouseholds
    ? householdSections.map((s) => ({ title: s.title, rows: s.households.map(renderHousehold) }))
    : sections.map((s) => ({ title: s.title, rows: s.people.map(renderRow) }));

  const countLabel = () => {
    const count = (showHouseholds ? households : people)?.length || 0;
    if (loading || count === 0) return undefined;
    if (showHouseholds) return Locale.label(count === 1 ? "mobile.community.householdCountOne" : "mobile.community.householdCount").replace("{}", String(count));
    return Locale.label(count === 1 ? "mobile.community.peopleCountOne" : "mobile.community.peopleCount").replace("{}", String(count));
  };

  return (
    <Box>
      <PageHead title={title} lede={countLabel()} />
      <Plate>
        <Box sx={{ px: { xs: "16px", md: "24px" }, pt: { xs: "16px", md: "22px" }, pb: "4px" }}>
          <SearchField
            value={searchText}
            onChange={setSearchText}
            label={Locale.label("mobile.screens.searchMembers")}
            placeholder={Locale.label("mobile.community.searchByName")}
          />
          <Box sx={{ mt: "12px" }}>
            <ViewToggle<DirectoryList>
              label={Locale.label("mobile.community.listBy")}
              value={list}
              onChange={(v) => router.replace(`/mobile/community?list=${v}`, { scroll: false })}
              options={[
                { value: "people", label: Locale.label("mobile.community.people") },
                { value: "households", label: Locale.label("mobile.community.households") }
              ]}
            />
          </Box>
        </Box>
        <Box sx={{ px: { xs: "16px", md: "24px" }, pt: "8px", pb: "16px" }}>
          {filteredPeople === null && peopleError && <LoadErrorAlert onRetry={() => refetchPeople()} />}
          {loading && !(filteredPeople === null && peopleError) && [0, 1, 2, 3].map((i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "center", gap: "12px", minHeight: 56 }}>
              <Skeleton variant="rounded" width={40} height={40} sx={{ borderRadius: "10px" }} />
              <Skeleton variant="text" width="45%" height={20} />
            </Box>
          ))}
          {!loading && shownSections.length === 0 && <QuietEmpty sx={{ py: "12px" }}>{Locale.label("mobile.screens.noMembersFound")}</QuietEmpty>}
          {!loading && shownSections.map((section) => (
            <Box key={section.title} component="section" aria-label={section.title} sx={{ mt: "10px" }}>
              <Eyebrow component="h3">{section.title}</Eyebrow>
              <RowList>{section.rows}</RowList>
            </Box>
          ))}
        </Box>
      </Plate>
    </Box>
  );
};
