import { useState } from "react";
import { Box, Button, CircularProgress, FormControl, InputLabel, MenuItem, Select, Switch, Typography } from "@mui/material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import type { VisibilityPreferenceInterface } from "@churchapps/helpers";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eyebrow, KeyValues, PlateSection, Row, Sheet, TextLink } from "../kit";
import { mobileTheme } from "../mobileTheme";
import { fieldStack, type Notify } from "./profileFields";

const tc = mobileTheme.colors;
const queryKey = ["visibilityPreferences", "my"];
const levels: Record<string, { label: string; description: string }> = {
  everyone: { label: "mobile.screens.everyone", description: "mobile.profileEdit.everyoneDesc" },
  members: { label: "mobile.screens.membersOnly", description: "mobile.profileEdit.membersDesc" },
  groups: { label: "mobile.screens.myGroupsOnly", description: "mobile.profileEdit.groupsDesc" },
  leaders: { label: "mobile.screens.leadersOnly", description: "mobile.profileEdit.leadersDesc" },
  staff: { label: "mobile.screens.staffOnly", description: "mobile.profileEdit.staffDesc" }
};
const fields = [
  { key: "address", label: "mobile.profileEdit.addressVisibility", id: "vis-address" },
  { key: "phoneNumber", label: "mobile.profileEdit.phoneVisibility", id: "vis-phone" },
  { key: "email", label: "mobile.profileEdit.emailVisibility", id: "vis-email" }
] as const;
type Visibility = Record<typeof fields[number]["key"], string>;

interface Props {
  personId?: string;
  optedOut: boolean;
  onOptOut: (hidden: boolean) => void;
  notify: Notify;
}

export function ProfilePrivacy({ personId, optedOut, onOptOut, notify }: Props) {
  const queryClient = useQueryClient();
  const { data: preferences } = useQuery<VisibilityPreferenceInterface>({
    queryKey,
    queryFn: () => ApiHelper.get("/visibilityPreferences/my", "MembershipApi"),
    enabled: !!personId
  });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hiddenDraft, setHiddenDraft] = useState<boolean>();
  const [draft, setDraft] = useState<Partial<Visibility>>({});
  const hidden = hiddenDraft ?? optedOut;
  const initial = {
    address: preferences?.address || "members",
    phoneNumber: preferences?.phoneNumber || "members",
    email: preferences?.email || "members"
  };
  const values = { ...initial, ...draft };
  const levelsChanged = !!preferences && fields.some(({ key }) => initial[key] !== values[key]);
  const hiddenChanged = hidden !== optedOut;

  const close = () => {
    setDraft({});
    setHiddenDraft(undefined);
    setOpen(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      const tasks: Promise<unknown>[] = [];
      if (levelsChanged) tasks.push(ApiHelper.post("/visibilityPreferences", [{ ...preferences, ...values }], "MembershipApi"));
      if (hiddenChanged && personId) tasks.push(ApiHelper.post("/users/updateOptedOut", { personId, optedOut: hidden }, "MembershipApi"));
      await Promise.all(tasks);
      if (levelsChanged) {
        queryClient.setQueryData(queryKey, { ...preferences, ...values });
        void queryClient.invalidateQueries({ queryKey });
      }
      if (hiddenChanged) onOptOut(hidden);
      notify(Locale.label("mobile.screens.visibilityPreferencesSaved"), "success");
      close();
    } catch (err) {
      notify((err as Error | undefined)?.message || Locale.label("mobile.screens.couldNotSaveVisibility"), "error");
    } finally {
      setSaving(false);
    }
  };

  const edit = <TextLink data-testid="profile-edit-privacy" onClick={() => setOpen(true)}>{Locale.label("mobile.screens.change")}</TextLink>;
  const hideLabel = Locale.label("mobile.profileEdit.hideFromDirectory");
  return (
    <>
      <PlateSection title={Locale.label("mobile.screens.tabPrivacy")} action={edit}>
        <KeyValues items={[
          { label: Locale.label("mobile.profileEdit.directory"), value: Locale.label(hidden ? "mobile.profileEdit.hiddenFromDirectory" : "mobile.profileEdit.shownInDirectory") },
          ...fields.map(({ key, label }) => ({ label: Locale.label(label), value: Locale.label(levels[values[key]]?.label) }))
        ]} />
      </PlateSection>
      <Sheet
        open={open}
        onClose={close}
        title={Locale.label("mobile.profileEdit.visibilityPreferences")}
        actions={(
          <>
            <Button variant="contained" onClick={save} disabled={saving || (!levelsChanged && !hiddenChanged)} sx={{ flex: { xs: 1, sm: "none" } }}>
              {saving ? <CircularProgress size={20} sx={{ color: "inherit" }} /> : Locale.label("mobile.screens.save")}
            </Button>
            <Button variant="outlined" onClick={close} disabled={saving}>{Locale.label("common.cancel")}</Button>
          </>
        )}
      >
        <Box sx={fieldStack}>
          <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("mobile.profileEdit.visibilityIntro")}</Typography>
          <Row
            title={hideLabel}
            trailing={<Switch checked={hidden} onChange={(event) => setHiddenDraft(event.target.checked)} slotProps={{ input: { "aria-label": hideLabel } }} />}
            sx={{ minHeight: 48, py: 0 }}
          />
          {fields.map(({ key, label, id }) => (
            <FormControl key={key} fullWidth>
              <InputLabel id={`${id}-label`}>{Locale.label(label)}</InputLabel>
              <Select
                labelId={`${id}-label`}
                label={Locale.label(label)}
                value={values[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              >
                {Object.entries(levels).map(([value, level]) => <MenuItem key={value} value={value}>{Locale.label(level.label)}</MenuItem>)}
              </Select>
            </FormControl>
          ))}
          <Box>
            <Eyebrow component="h3">{Locale.label("mobile.profileEdit.visibilityLevels")}</Eyebrow>
            <Box sx={{ mt: "8px" }}>
              <KeyValues items={Object.values(levels).map((level) => ({ label: Locale.label(level.label), value: Locale.label(level.description) }))} />
            </Box>
          </Box>
        </Box>
      </Sheet>
    </>
  );
}
