"use client";

import { useEffect, useMemo, useState } from "react";
import { Box, FormControl, Grid, InputLabel, MenuItem, Select, TextField, Typography } from "@mui/material";
import { ApiHelper, Loading, Locale } from "@churchapps/apphelper";
import type { GroupInterface } from "@churchapps/helpers";
import GroupCard from "./GroupCard";
import { AutoScrollStrip } from "../elements/AutoScrollStrip";

interface Props {
  churchId: string;
  category?: string;
  label?: string;
  title?: string;
  // English heading resolved on the server, shown until the browser's Locale has loaded.
  defaultTitle?: string;
  showSearch?: boolean;
  showCategory?: boolean;
  // "autoscroll" shows the matching groups in one row that steps along by itself.
  layout?: "grid" | "autoscroll";
  // The /groups page owns its h1; as an element on a website page the heading is a section under the page's own h1.
  headingComponent?: "h1" | "h2";
}

export const GroupsBrowser = (props: Props) => {
  const [groups, setGroups] = useState<GroupInterface[] | undefined>(undefined);
  const [campuses, setCampuses] = useState<{ id?: string; name?: string }[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("");
  const [campus, setCampus] = useState<string>("");

  useEffect(() => {
    if (!props.churchId) return;
    ApiHelper.getAnonymous(`/groups/public/${props.churchId}/list`, "MembershipApi").then((data: GroupInterface[]) => {
      setGroups(Array.isArray(data) ? data : []);
    }).catch(() => setGroups([]));
    ApiHelper.getAnonymous(`/campuses/public/${props.churchId}`, "MembershipApi").then((data: { id?: string; name?: string }[]) => {
      setCampuses(Array.isArray(data) ? data : []);
    }).catch(() => setCampuses([]));
  }, [props.churchId]);

  const filtered = useMemo(() => {
    if (!groups) return [];
    const lowerSearch = search.trim().toLowerCase();
    const presetCategory = props.category?.trim().toLowerCase();
    const presetLabel = props.label?.trim().toLowerCase();
    const userCategory = category.trim().toLowerCase();
    return groups.filter((g) => {
      if (presetCategory && (g.categoryName || "").toLowerCase() !== presetCategory) return false;
      if (presetLabel) {
        const labels = (g.labelArray || []).map((l) => (l || "").toLowerCase());
        if (!labels.includes(presetLabel)) return false;
      }
      if (userCategory && (g.categoryName || "").toLowerCase() !== userCategory) return false;
      // Campus filter: when a campus is selected, only groups assigned to it
      // show. Unassigned groups (no campusId) appear only when no campus is set.
      if (campus && g.campusId !== campus) return false;
      if (lowerSearch) {
        const haystack = `${g.name || ""} ${g.about || ""} ${g.categoryName || ""}`.toLowerCase();
        if (!haystack.includes(lowerSearch)) return false;
      }
      return true;
    });
  }, [groups, search, category, campus, props.category, props.label]);

  const categories = useMemo(() => {
    if (!groups) return [];
    return [...new Set(groups.map((g) => g.categoryName).filter(Boolean))] as string[];
  }, [groups]);

  // The heading renders before the groups load so the page has its h1 in the server HTML.
  // Locale isn't loaded during server rendering or hydration, so use the server's label until it is.
  const heading = (
    <Typography variant="h4" component={props.headingComponent || "h1"} sx={{ mb: 2, fontWeight: 600 }}>
      {props.title || (!Locale.isInitialized() && props.defaultTitle) || Locale.label("groupsPage.findAGroup")}
    </Typography>
  );

  if (!groups) return <Box>{heading}<Loading /></Box>;

  const showSearch = props.showSearch !== false;
  const showCategory = props.showCategory !== false && !props.category && categories.length > 1;
  const showCampus = campuses.length > 1;
  const filterCount = (showCategory ? 1 : 0) + (showCampus ? 1 : 0);
  const searchMd = 12 - filterCount * 4;

  return (
    <Box data-testid="groups-browser">
      {heading}
      {(showSearch || showCategory || showCampus) && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {showSearch && (
            <Grid size={{ xs: 12, md: searchMd }}>
              <TextField
                fullWidth
                placeholder={Locale.label("groupsPage.searchPlaceholder", "Search groups by name or description")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                size="small"
                inputProps={{ "data-testid": "groups-browser-search" }}
              />
            </Grid>
          )}
          {showCategory && (
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="groups-browser-category-label">{Locale.label("groupsPage.category", "Category")}</InputLabel>
                <Select
                  labelId="groups-browser-category-label"
                  label={Locale.label("groupsPage.category", "Category")}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  inputProps={{ "data-testid": "groups-browser-category" }}>
                  <MenuItem value="">{Locale.label("groupsPage.allCategories", "All categories")}</MenuItem>
                  {categories.map((c) => (
                    <MenuItem key={c} value={c}>{c}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}
          {showCampus && (
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="groups-browser-campus-label">{Locale.label("groupsPage.campus", "Campus")}</InputLabel>
                <Select
                  labelId="groups-browser-campus-label"
                  label={Locale.label("groupsPage.campus", "Campus")}
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  inputProps={{ "data-testid": "groups-browser-campus" }}>
                  <MenuItem value="">{Locale.label("groupsPage.allCampuses", "All campuses")}</MenuItem>
                  {campuses.map((c) => (
                    <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      )}
      {props.layout === "autoscroll" && filtered.length > 0 ? (
        <AutoScrollStrip enabled testId="groups-browser-strip">
          {filtered.map((group) => <Box key={group.id} data-testid="groups-browser-tile"><GroupCard group={group} /></Box>)}
        </AutoScrollStrip>
      ) : (
        <Grid container spacing={3}>
          {filtered.length > 0 ? (
            filtered.map((group) => (
              <Grid key={group.id} size={{ xs: 12, sm: 6, md: 4 }}>
                <GroupCard group={group} />
              </Grid>
            ))
          ) : (
            <Grid size={{ xs: 12 }}>
              <Box data-testid="groups-browser-empty" sx={{ textAlign: "center", py: 4, color: "text.secondary" }}>
                {Locale.label("groupsPage.noMatches", "No groups match your filters.")}
              </Box>
            </Grid>
          )}
        </Grid>
      )}
    </Box>
  );
};
