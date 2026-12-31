"use client";

import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  TextField,
  Typography
} from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";
import PhotoCameraOutlinedIcon from "@mui/icons-material/PhotoCameraOutlined";
import { ApiHelper, Locale, PersonHelper, UserHelper } from "@churchapps/apphelper";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { GroupInterface, PersonInterface, TaskInterface } from "@churchapps/helpers";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { parseTitleOptions } from "@/helpers/TitleOptions";
import { useMyProfile } from "../../helpers/myRecords";
import { canEditHouseholdMember } from "@/helpers/HouseholdEdit";
import UserContext from "@/context/UserContext";
import { mobileTheme } from "../mobileTheme";
import { Eyebrow, KeyValues, PageHead, Plate, PlateSection, QuietEmpty, Row, RowList, Sheet, SignInPrompt, StatusBadge, TextLink } from "../kit";
import { ProfileAccount } from "../profile/ProfileAccount";
import { ProfilePrivacy } from "../profile/ProfilePrivacy";
import { fieldLabelKeys, fieldStack, readField, writeField, type ProfileField, type Notify } from "../profile/profileFields";
import { ProfileCustomFieldInput } from "../profile/ProfileCustomFieldInput";
import { displayValue, isInvalidValue, isSameValue, toInputValue, toRequestValue, type CustomFieldInputValue, type MemberCustomFields } from "@/helpers/memberCustomFields";
import { householdRoleLabel } from "@/helpers/valueLabels";

interface Props {
  config?: ConfigurationInterface;
}

type SheetKey = "name" | "contact" | "custom" | "household";

// PersonHelper only recognizes PNG data URLs; the cropper produces JPEG.
const photoSrc = (p: PersonInterface) => (p.photo ? (p.photo.startsWith("data:") ? p.photo : PersonHelper.getPhotoUrl(p)) : undefined);

const HOUSEHOLD_ROLES = ["Head", "Spouse", "Child", "Other"];

const emptyPerson: PersonInterface = {
  name: { first: "", middle: "", last: "", display: "" },
  contactInfo: {
    email: "",
    mobilePhone: "",
    homePhone: "",
    workPhone: "",
    address1: "",
    address2: "",
    city: "",
    state: "",
    zip: ""
  }
} as PersonInterface;

// Sent as JSON in the familyMember requested change; staff approval reads the same shape.
interface PendingFamilyMember { first: string; last: string; prefix: string; mobilePhone: string; email: string; photo: string; householdRole: string }
const blankFamilyMember = (last = ""): PendingFamilyMember => ({ first: "", last, prefix: "", mobilePhone: "", email: "", photo: "", householdRole: "Other" });

const resizePhotoToDataUrl = async (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error(Locale.label("mobile.profileEdit.unableToReadImage")));
  reader.onload = () => {
    const src = typeof reader.result === "string" ? reader.result : "";
    if (!src) { reject(new Error(Locale.label("mobile.profileEdit.unableToReadImage"))); return; }
    const img = new Image();
    img.onerror = () => reject(new Error(Locale.label("mobile.profileEdit.unableToDecodeImage")));
    img.onload = () => {
      const targetH = 300;
      const targetW = Math.round((targetH * 4) / 3);
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error(Locale.label("mobile.profileEdit.canvasNotAvailable"))); return; }

      const srcAspect = img.width / img.height;
      const dstAspect = targetW / targetH;
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (srcAspect > dstAspect) {

        sw = Math.round(img.height * dstAspect);
        sx = Math.round((img.width - sw) / 2);
      } else if (srcAspect < dstAspect) {

        sh = Math.round(img.width / dstAspect);
        sy = Math.round((img.height - sh) / 2);
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      // PNG, because a direct save only stores PNG photos.
      resolve(canvas.toDataURL("image/png"));
    };
    img.src = src;
  };
  reader.readAsDataURL(file);
});

export const ProfileEditPage = ({ config }: Props) => {
  const tc = mobileTheme.colors;
  const router = useRouter();
  const userContext = useContext(UserContext);
  const queryClient = useQueryClient();
  const personId = UserHelper.currentUserChurch?.person?.id;
  // ?personId= edits another household member; those changes always go to staff for approval.
  const requestedMemberId = useSearchParams()?.get("personId") || "";
  const editingMember = !!requestedMemberId && requestedMemberId !== personId;

  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [person, setPerson] = useState<PersonInterface | null>(null);
  const [initial, setInitial] = useState<PersonInterface | null>(null);
  const [modifiedFields, setModifiedFields] = useState<Set<ProfileField>>(() => new Set());
  const [pendingFamilyMembers, setPendingFamilyMembers] = useState<PendingFamilyMember[]>([]);
  const [newMember, setNewMember] = useState<PendingFamilyMember>(() => blankFamilyMember());
  const [customEdits, setCustomEdits] = useState<Record<string, CustomFieldInputValue>>({});
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ open: boolean; msg: string; severity: "success" | "error" | "info" }>({
    open: false,
    msg: "",
    severity: "success"
  });
  const closeSnack = () => setSnack((previous) => ({ ...previous, open: false }));
  const notify: Notify = (msg, severity) => setSnack({ open: true, msg, severity });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const familyPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const { serverPerson, personLoading, householdId, household, householdLoading, householdIsError } = useMyProfile(personId);

  const member = editingMember ? household.find((h) => h.id === requestedMemberId) : undefined;
  const memberEditable = editingMember && canEditHouseholdMember(serverPerson, member);
  const subject = editingMember ? (memberEditable ? member : undefined) : serverPerson;

  const churchId = UserHelper.currentUserChurch?.church?.id || config?.church?.id;

  const { data: publicSettings, isFetched: settingsFetched } = useQuery<Record<string, string>>({
    queryKey: ["publicSettings", churchId],
    queryFn: () => ApiHelper.get(`/settings/public/${churchId}`, "MembershipApi"),
    enabled: !!churchId
  });

  // The custom fields this church shows members on their own profile. Never for a household member.
  const customQueryKey = ["customFieldsSelf", personId];
  const { data: customData } = useQuery<MemberCustomFields>({
    queryKey: customQueryKey,
    queryFn: () => ApiHelper.get("/customfieldvalues/self", "MembershipApi"),
    enabled: !!personId && !editingMember
  });
  const customFields = useMemo(() => (!editingMember && Array.isArray(customData?.fields) ? customData.fields : []), [editingMember, customData]);
  const customValues = customData?.values;
  const changedCustomFields = useMemo(
    () => customFields.filter((f) => f.mode === "edit" && f.key in customEdits && !isSameValue(customEdits[f.key], toInputValue(f, customValues?.[f.key]))),
    [customFields, customValues, customEdits]
  );
  const customInvalid = changedCustomFields.some((f) => isInvalidValue(f, customEdits[f.key]));

  // Blank Directory Approval Group means member edits apply directly, with no staff review.
  // This cached copy only drives labels; handleSave re-reads settings before it picks a path.
  const requiresApproval = !!(publicSettings?.directoryApprovalGroupId || "");
  const titleOptions = useMemo(() => parseTitleOptions(publicSettings?.titleOptions), [publicSettings]);
  // Don't offer a button whose label promises a path we haven't confirmed yet.
  const settingsSettled = !churchId || settingsFetched;

  useEffect(() => {
    if (!personId) {
      setPerson({ ...emptyPerson });
      setInitial({ ...emptyPerson });
      return;
    }
    if (!subject) {
      setPerson(null);
      setInitial(null);
      return;
    }
    const merged: PersonInterface = {
      ...emptyPerson,
      ...subject,
      name: { ...emptyPerson.name, ...(subject.name || {}) },
      contactInfo: { ...emptyPerson.contactInfo, ...(subject.contactInfo || {}) }
    };
    setPerson(merged);
    setInitial(merged);
    setModifiedFields(new Set());
  }, [personId, subject]);

  const loading = (personLoading || (editingMember && householdLoading)) && !person;

  const setField = useCallback((key: ProfileField, value: string) => {
    setPerson((prev) => (prev ? writeField(prev, key, value) : prev));
    setModifiedFields((prev) => new Set(prev).add(key));
  }, []);

  const selectPhoto = async (e: React.ChangeEvent<HTMLInputElement>, apply: (photo: string) => void) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError(Locale.label("mobile.profileEdit.selectImageFile"));
      return;
    }
    setPhotoError(null);
    try {
      apply(await resizePhotoToDataUrl(file));
    } catch (err) {
      setPhotoError((err as Error | undefined)?.message || Locale.label("mobile.screens.couldNotProcessImage"));
    }
  };

  // Clearing photoUpdated is what takes the photo down; a staff-reviewed church gets a "photo" change with an empty value.
  const handleRemovePhoto = () => {
    setPhotoError(null);
    setPerson((p) => (p ? { ...p, photo: "", photoUpdated: undefined } : p));
    setModifiedFields((prev) => {
      const next = new Set(prev);
      // Nothing to remove if the saved profile never had a photo; only a newly picked one is being dropped.
      if (initial?.photo) next.add("photo");
      else next.delete("photo");
      return next;
    });
  };

  const profileChanges = useMemo(() => {
    if (!person) return [];
    const changes: { field: string; label: string; value: ReturnType<typeof toRequestValue> }[] = [];
    modifiedFields.forEach((key) => {
      changes.push({ field: key, label: Locale.label(fieldLabelKeys[key]), value: readField(person, key) });
    });
    changedCustomFields.forEach((f) => {
      changes.push({ field: `custom.${f.key}`, label: f.label, value: toRequestValue(f, customEdits[f.key]) });
    });
    pendingFamilyMembers.forEach((m) => {
      changes.push({ field: "familyMember", label: Locale.label("mobile.profileEdit.addFamilyMember"), value: JSON.stringify(m) });
    });
    return changes;
  }, [person, modifiedFields, changedCustomFields, customEdits, pendingFamilyMembers]);

  const hasChanges = profileChanges.length > 0;

  const handleSave = async (): Promise<boolean> => {
    if (!person || !initial) return false;
    if (profileChanges.length === 0) {
      notify(Locale.label("mobile.screens.noChangesToSubmit"), "info");
      return false;
    }
    setSaving(true);
    // Re-read settings on the write path so a still-loading or failed query can never
    // downgrade an approval church into a direct save.
    let saveWithApproval = requiresApproval;
    try {
      if (!churchId) throw new Error(Locale.label("mobile.screens.unableToLoadChurch"));
      const settings: Record<string, string> = await ApiHelper.get(`/settings/public/${churchId}`, "MembershipApi");
      const approvalGroupId: string = settings?.directoryApprovalGroupId || "";
      // A household member's changes never take the direct-save path; the Api refuses them without an approval group.
      if (editingMember && !approvalGroupId) throw new Error(Locale.label("mobile.profileEdit.memberNeedsApproval"));
      saveWithApproval = !!approvalGroupId;

      const id = editingMember ? requestedMemberId : person.id || UserHelper.currentUserChurch?.person?.id;
      const displayName = [person.name?.first, person.name?.last].filter(Boolean).join(" ");
      const submitterId = editingMember ? personId : id;
      const submitterName = editingMember ? [serverPerson?.name?.first, serverPerson?.name?.last].filter(Boolean).join(" ") : displayName;

      if (saveWithApproval) {
        const task: TaskInterface = {
          dateCreated: new Date(),
          associatedWithType: "person",
          associatedWithId: id,
          associatedWithLabel: displayName,
          createdByType: "person",
          createdById: submitterId,
          createdByLabel: submitterName,
          title: `Profile changes for ${displayName || "member"}`,
          status: "Open",
          data: JSON.stringify(profileChanges)
        };

        try {
          const group: GroupInterface = await ApiHelper.get(`/groups/${approvalGroupId}`, "MembershipApi");
          task.assignedToType = "group";
          task.assignedToId = approvalGroupId;
          task.assignedToLabel = group?.name;
        } catch {

        }

        await ApiHelper.post("/tasks?type=directoryUpdate", [task], "DoingApi");
      } else {
        // Nobody would ever review an unassigned task, so save the record itself. Edit Self
        // only covers the member's own row, so family members go through their own endpoint,
        // which files them in this member's household. Custom fields go first: the Api checks their
        // values, and a refusal should leave nothing half saved.
        if (changedCustomFields.length > 0) {
          const values = changedCustomFields.map((f) => ({ fieldKey: f.key, value: toRequestValue(f, customEdits[f.key]) }));
          queryClient.setQueryData(customQueryKey, await ApiHelper.post("/customfieldvalues/self", values, "MembershipApi"));
        }
        if (modifiedFields.size > 0) await ApiHelper.post("/people", [{ ...person, id }], "MembershipApi");
        for (const m of pendingFamilyMembers) await ApiHelper.post("/people/familyMember", m, "MembershipApi");
        if (pendingFamilyMembers.length > 0) queryClient.invalidateQueries({ queryKey: ["household", householdId] });
      }

      // Photo uploads on submit, so refresh to show new image without sign-out.
      if (editingMember) queryClient.invalidateQueries({ queryKey: ["household", householdId] });
      else if (id) {
        try {
          const fresh = await ApiHelper.get("/people/" + id, "MembershipApi");
          if (fresh) userContext?.setPerson(fresh);
          queryClient.invalidateQueries({ queryKey: ["person", id] });
        } catch {
          // Non-fatal: the submit already succeeded.
        }
      }

      setInitial(person);
      setModifiedFields(new Set());
      setCustomEdits({});
      setPendingFamilyMembers([]);
      notify(Locale.label(saveWithApproval ? "mobile.screens.changesSubmittedForApproval" : "mobile.screens.changesSaved"), "success");

      setTimeout(() => {
        try { router.back(); } catch { }
      }, 900);
      return true;
    } catch (err) {
      console.error("Profile save error", err);
      const message = saveWithApproval ? "mobile.screens.unableToSubmitChanges" : "mobile.screens.unableToSaveChanges";
      notify((err as Error | undefined)?.message || Locale.label(message), "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setDiscardOpen(false);
    setSheet(null);
    if (initial) setPerson(initial);
    setModifiedFields(new Set());
    setCustomEdits({});
    setPendingFamilyMembers([]);
  };

  const handleAddFamilyMember = () => {
    const first = newMember.first.trim();
    if (!first) return;
    const member = { ...newMember, first, last: newMember.last.trim() || person?.name?.last || "", prefix: newMember.prefix.trim(), mobilePhone: newMember.mobilePhone.trim(), email: newMember.email.trim() };
    setPendingFamilyMembers((prev) => [...prev, member]);
    setNewMember(blankFamilyMember(person?.name?.last || ""));
  };

  // A new family member usually shares the member's last name, so it starts filled in.
  const memberLastName = initial?.name?.last || "";
  useEffect(() => {
    setNewMember((m) => (m.first || m.last ? m : { ...m, last: memberLastName }));
  }, [memberLastName]);

  const handleRemoveFamilyMember = (index: number) => {
    setPendingFamilyMembers((prev) => prev.filter((_, i) => i !== index));
  };

  const [discardOpen, setDiscardOpen] = useState(false);

  const closeProfileSheet = () => {
    if (hasChanges) setDiscardOpen(true);
    else setSheet(null);
  };

  const saveProfileSheet = async () => {
    if (await handleSave()) setSheet(null);
  };

  if (!userContext?.user?.firstName) return <SignInPrompt title={Locale.label("mobile.profileEdit.signedOutTitle")} lede={Locale.label("mobile.profileEdit.signedOutBody")} />;

  if (loading) {
    return (
      <Box sx={{ py: "48px", display: "flex", justifyContent: "center" }}>
        <CircularProgress sx={{ color: tc.primary }} />
      </Box>
    );
  }

  if (editingMember && !memberEditable && !personLoading && !householdLoading) {
    return (
      <Box sx={{ pb: "24px" }}>
        <PageHead title={Locale.label("mobile.profileEdit.editMemberTitle")} />
        <Plate>
          <PlateSection>
            <Box data-testid="household-member-not-editable"><QuietEmpty>{Locale.label("mobile.profileEdit.memberNotEditable")}</QuietEmpty></Box>
            <TextLink href="/mobile/profileEdit" sx={{ mt: "12px", display: "inline-block" }}>{Locale.label("mobile.profileEdit.backToProfile")}</TextLink>
          </PlateSection>
        </Plate>
      </Box>
    );
  }

  if (!person) return null;

  const displayInitial = (person.name?.first?.charAt(0) || "?").toUpperCase();
  const fullName = [person.name?.first, person.name?.middle, person.name?.last].filter(Boolean).join(" ");
  const otherHousehold = household.filter((h) => h.id !== person.id);
  const address = [
    [person.contactInfo?.address1, person.contactInfo?.address2].filter(Boolean).join(", "),
    [person.contactInfo?.city, [person.contactInfo?.state, person.contactInfo?.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")
  ].filter(Boolean).join(", ");
  const contactItems = [
    { label: Locale.label("person.email"), value: person.contactInfo?.email },
    { label: Locale.label("mobile.details.mobilePhone"), value: person.contactInfo?.mobilePhone },
    { label: Locale.label("mobile.profileEdit.homePhone"), value: person.contactInfo?.homePhone },
    { label: Locale.label("mobile.profileEdit.workPhone"), value: person.contactInfo?.workPhone },
    { label: Locale.label("mobile.profileEdit.sectionAddress"), value: address },
    { label: Locale.label("mobile.profileEdit.birthDate"), value: readField(person, "birthDate") },
    { label: Locale.label("mobile.profileEdit.anniversary"), value: readField(person, "anniversary") }
  ];
  const hasContact = contactItems.some((i) => !!i.value);
  const customItems = customFields.map((f) => ({ label: f.label, value: displayValue(f, customValues?.[f.key], Locale.label("mobile.profileEdit.yes"), Locale.label("mobile.profileEdit.no")) }));
  const editLink = (key: SheetKey, label = Locale.label("mobile.details.edit")) => (
    <TextLink data-testid={`profile-edit-${key}`} onClick={() => setSheet(key)}>{label}</TextLink>
  );
  const photoErrorMessage = photoError && <Typography sx={{ fontSize: 13, color: tc.error }}>{photoError}</Typography>;

  const renderField = (
    key: ProfileField,
    opts?: { type?: string; inputMode?: "text" | "tel" | "email" | "numeric" | "url" | "search"; autoComplete?: string }
  ) => (
    <TextField
      label={Locale.label(fieldLabelKeys[key])}
      value={readField(person, key)}
      onChange={(e) => setField(key, e.target.value)}
      type={opts?.type || "text"}
      inputProps={{ inputMode: opts?.inputMode, autoComplete: opts?.autoComplete }}
      fullWidth
      InputLabelProps={opts?.type === "date" ? { shrink: true } : undefined}
    />
  );

  const renderNameSheet = () => (
    <Box sx={fieldStack}>
      <Box sx={{ display: "flex", alignItems: "center", gap: "16px" }}>
        <Avatar src={photoSrc(person)} sx={{ width: 72, height: 72, bgcolor: tc.chip, color: tc.onChip, fontSize: 26, fontWeight: 600 }}>
          {displayInitial}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }}>
            <Button variant="outlined" onClick={() => { setPhotoError(null); fileInputRef.current?.click(); }} startIcon={<PhotoCameraOutlinedIcon />}>
              {Locale.label("mobile.profileEdit.changePhoto")}
            </Button>
            {person.photo && <TextLink danger onClick={handleRemovePhoto} data-testid="profile-remove-photo">{Locale.label("mobile.profileEdit.removePhoto")}</TextLink>}
          </Box>
          <Typography sx={{ fontSize: 12.5, color: tc.textSecondary, mt: "6px" }}>{Locale.label("mobile.profileEdit.photoHint")}</Typography>
          {photoErrorMessage}
          <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => selectPhoto(e, (photo) => setField("photo", photo))} />
        </Box>
      </Box>
      <Autocomplete
        freeSolo
        options={titleOptions}
        value={readField(person, "name.prefix")}
        onInputChange={(_, val) => { if (val !== readField(person, "name.prefix")) setField("name.prefix", val); }}
        renderInput={(params) => <TextField {...params} fullWidth label={Locale.label("checkin.guestRegister.personTitle")} inputProps={{ ...params.inputProps, maxLength: 10, "data-testid": "profile-title" } as React.InputHTMLAttributes<HTMLInputElement>} />}
      />
      {renderField("name.first", { autoComplete: "given-name" })}
      {renderField("name.middle", { autoComplete: "additional-name" })}
      {renderField("name.last", { autoComplete: "family-name" })}
    </Box>
  );

  const renderContactSheet = () => (
    <Box sx={fieldStack}>
      {renderField("contactInfo.email", { type: "email", inputMode: "email", autoComplete: "email" })}
      {renderField("contactInfo.mobilePhone", { type: "tel", inputMode: "tel", autoComplete: "tel" })}
      {renderField("contactInfo.homePhone", { type: "tel", inputMode: "tel" })}
      {renderField("contactInfo.workPhone", { type: "tel", inputMode: "tel" })}
      {renderField("birthDate", { type: "date" })}
      {renderField("anniversary", { type: "date" })}
      <Eyebrow component="h3">{Locale.label("mobile.profileEdit.sectionAddress")}</Eyebrow>
      {renderField("contactInfo.address1", { autoComplete: "address-line1" })}
      {renderField("contactInfo.address2", { autoComplete: "address-line2" })}
      {renderField("contactInfo.city", { autoComplete: "address-level2" })}
      <Box sx={{ display: "flex", gap: "12px" }}>
        <Box sx={{ flex: 1 }}>{renderField("contactInfo.state", { autoComplete: "address-level1" })}</Box>
        <Box sx={{ flex: 1 }}>{renderField("contactInfo.zip", { inputMode: "numeric", autoComplete: "postal-code" })}</Box>
      </Box>
    </Box>
  );

  const renderCustomSheet = () => (
    <Box sx={fieldStack}>
      {customFields.filter((f) => f.mode === "edit").map((f) => (
        <ProfileCustomFieldInput
          key={f.key}
          field={f}
          value={customEdits[f.key] ?? toInputValue(f, customValues?.[f.key])}
          changed={changedCustomFields.includes(f)}
          onChange={(value) => setCustomEdits((prev) => ({ ...prev, [f.key]: value }))}
        />
      ))}
    </Box>
  );

  const renderHouseholdSheet = () => (
    <Box sx={fieldStack}>
      <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label(requiresApproval ? "mobile.profileEdit.familyMemberHint" : "mobile.profileEdit.familyMemberDirectHint")}</Typography>
      <TextField
        label={Locale.label("person.firstName")}
        value={newMember.first}
        onChange={(e) => setNewMember({ ...newMember, first: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddFamilyMember(); } }}
        inputProps={{ "data-testid": "family-member-first" }}
        fullWidth
      />
      <TextField label={Locale.label("person.lastName")} value={newMember.last} onChange={(e) => setNewMember({ ...newMember, last: e.target.value })} inputProps={{ "data-testid": "family-member-last" }} fullWidth />
      <Autocomplete
        freeSolo
        options={titleOptions}
        value={newMember.prefix}
        onInputChange={(_, val) => setNewMember((m) => ({ ...m, prefix: val }))}
        renderInput={(params) => <TextField {...params} fullWidth label={Locale.label("checkin.guestRegister.personTitle")} inputProps={{ ...params.inputProps, maxLength: 10, "data-testid": "family-member-title" } as React.InputHTMLAttributes<HTMLInputElement>} />}
      />
      <TextField label={Locale.label("person.email")} type="email" value={newMember.email} onChange={(e) => setNewMember({ ...newMember, email: e.target.value })} inputProps={{ inputMode: "email", "data-testid": "family-member-email" }} fullWidth />
      <TextField label={Locale.label("mobile.details.mobilePhone")} type="tel" value={newMember.mobilePhone} onChange={(e) => setNewMember({ ...newMember, mobilePhone: e.target.value })} inputProps={{ inputMode: "tel", "data-testid": "family-member-phone" }} fullWidth />
      <FormControl fullWidth>
        <InputLabel id="family-member-role">{Locale.label("checkin.guestRegister.householdRole")}</InputLabel>
        <Select labelId="family-member-role" label={Locale.label("checkin.guestRegister.householdRole")} value={newMember.householdRole} onChange={(e: SelectChangeEvent) => setNewMember({ ...newMember, householdRole: e.target.value })} data-testid="family-member-role">
          {HOUSEHOLD_ROLES.map((r) => <MenuItem key={r} value={r}>{Locale.label("checkin.guestRegister.householdRoles." + r)}</MenuItem>)}
        </Select>
      </FormControl>
      <Box sx={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {newMember.photo && <Avatar src={newMember.photo} sx={{ width: 48, height: 48 }} data-testid="family-member-photo-preview" />}
        <Button variant="outlined" onClick={() => familyPhotoInputRef.current?.click()} startIcon={<PhotoCameraOutlinedIcon />} data-testid="family-member-photo">
          {Locale.label(newMember.photo ? "mobile.profileEdit.changePhoto" : "mobile.profileEdit.addPhoto")}
        </Button>
        <input ref={familyPhotoInputRef} type="file" accept="image/*" hidden onChange={(e) => selectPhoto(e, (photo) => setNewMember((current) => ({ ...current, photo })))} data-testid="family-member-photo-input" />
      </Box>
      {photoErrorMessage}
      <Button variant="outlined" onClick={handleAddFamilyMember} disabled={!newMember.first.trim()} data-testid="family-member-add">
        {Locale.label("mobile.group.add")}
      </Button>
      {pendingFamilyMembers.length > 0 && (
        <Box>
          <Eyebrow component="h3">{Locale.label("mobile.profileEdit.pendingFamilyMembers")}</Eyebrow>
          <RowList>
            {pendingFamilyMembers.map((m, idx) => (
              <Row
                key={`${m.first}-${idx}`}
                title={[m.prefix, m.first, m.last].filter(Boolean).join(" ")}
                subtitle={[Locale.label("checkin.guestRegister.householdRoles." + m.householdRole), m.email].filter(Boolean).join(" · ")}
                trailing={<TextLink danger onClick={() => handleRemoveFamilyMember(idx)}>{Locale.label("mobile.screens.remove")}</TextLink>}
                sx={{ minHeight: 44 }}
              />
            ))}
          </RowList>
          <Typography sx={{ fontSize: 12.5, color: tc.textSecondary, mt: "4px" }}>{Locale.label(requiresApproval ? "mobile.profileEdit.pendingFamilyMembersHint" : "mobile.profileEdit.pendingFamilyMembersDirectHint")}</Typography>
        </Box>
      )}
    </Box>
  );

  const profileSheetTitle = sheet === "name"
    ? Locale.label("mobile.profileEdit.photoAndName")
    : sheet === "contact"
      ? Locale.label("mobile.profileEdit.sectionContact")
      : sheet === "custom"
        ? Locale.label("mobile.profileEdit.additionalInfo")
        : Locale.label("mobile.profileEdit.addFamilyMember");


  return (
    <Box sx={{ pb: "24px" }}>
      {editingMember
        ? <PageHead title={fullName || Locale.label("mobile.profileEdit.editMemberTitle")} lede={Locale.label("mobile.profileEdit.memberLede")} />
        : <PageHead title={Locale.label("mobile.profileEdit.title")} lede={requiresApproval ? Locale.label("mobile.profileEdit.approvalLede") : undefined} />}
      <Plate>
        <PlateSection title={Locale.label("mobile.profileEdit.photoAndName")} action={editLink("name")}>
          <Box sx={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <Avatar src={photoSrc(person)} sx={{ width: 64, height: 64, bgcolor: tc.chip, color: tc.onChip, fontSize: 24, fontWeight: 600 }}>
              {displayInitial}
            </Avatar>
            <Typography sx={{ fontSize: 18, lineHeight: "24px", fontWeight: 600, color: tc.text, overflowWrap: "anywhere" }}>{fullName || "—"}</Typography>
          </Box>
        </PlateSection>

        <PlateSection title={Locale.label("mobile.profileEdit.sectionContact")} action={editLink("contact")}>
          {hasContact ? <KeyValues items={contactItems} /> : <QuietEmpty>{Locale.label("mobile.profileEdit.noContactInfo")}</QuietEmpty>}
        </PlateSection>

        {customFields.length > 0 && (
          <PlateSection title={Locale.label("mobile.profileEdit.additionalInfo")} action={customFields.some((f) => f.mode === "edit") ? editLink("custom") : undefined}>
            {customItems.some((i) => i.value) ? <KeyValues items={customItems} /> : <QuietEmpty>{Locale.label("mobile.profileEdit.noAdditionalInfo")}</QuietEmpty>}
          </PlateSection>
        )}

        {!editingMember && <>
          <PlateSection title={Locale.label("mobile.screens.tabHousehold")} action={editLink("household", Locale.label("mobile.profileEdit.addFamilyMember"))}>
            {householdLoading && householdId && <CircularProgress sx={{ color: tc.primary }} size={24} />}
            {!householdLoading && !householdId && <QuietEmpty>{Locale.label("mobile.profileEdit.noHouseholdLinked")}</QuietEmpty>}
            {!householdLoading && householdIsError && householdId && <QuietEmpty sx={{ color: tc.error }}>{Locale.label("mobile.profileEdit.couldNotLoadHousehold")}</QuietEmpty>}
            {!householdLoading && !householdIsError && !!householdId && otherHousehold.length === 0 && <QuietEmpty>{Locale.label("mobile.profileEdit.noOtherHouseholdMembers")}</QuietEmpty>}
            {!householdLoading && !householdIsError && otherHousehold.length > 0 && (
              <RowList>
                {otherHousehold.map((h) => {
                  const editable = requiresApproval && canEditHouseholdMember(serverPerson, h);
                  const name = h.name?.display || Locale.label("mobile.components.unknown");
                  return (
                    <Row
                      key={h.id}
                      href={editable ? undefined : `/mobile/community/${h.id}`}
                      chevron={!editable}
                      trailing={editable ? <TextLink href={`/mobile/profileEdit?personId=${h.id}`} aria-label={`${Locale.label("mobile.details.edit")} ${name}`} data-testid={`household-member-edit-${h.id}`}>{Locale.label("mobile.details.edit")}</TextLink> : undefined}
                      leading={(
                        <Avatar src={h.photo ? PersonHelper.getPhotoUrl(h) : undefined} sx={{ width: 40, height: 40, bgcolor: tc.chip, color: tc.onChip, fontSize: 15, fontWeight: 600 }}>
                          {(h.name?.first?.charAt(0) || "?").toUpperCase()}
                        </Avatar>
                      )}
                      title={name}
                      subtitle={householdRoleLabel(h.householdRole) || Locale.label("mobile.details.householdMember")}
                    />
                  );
                })}
              </RowList>
            )}
          </PlateSection>

          <ProfileAccount notify={notify} />
          <ProfilePrivacy
            personId={person.id}
            optedOut={!!person.optedOut}
            onOptOut={(optedOut) => {
              setPerson((current) => current && { ...current, optedOut });
              setInitial((current) => current && { ...current, optedOut });
            }}
            notify={notify}
          />
        </>}
      </Plate>

      <Sheet
        open={sheet !== null}
        onClose={closeProfileSheet}
        title={profileSheetTitle}
        actions={(
          <>
            <Button variant="contained" onClick={saveProfileSheet} disabled={saving || !settingsSettled || customInvalid} sx={{ flex: { xs: 1, sm: "none" } }}>
              {saving ? <CircularProgress size={20} sx={{ color: "inherit" }} /> : requiresApproval || editingMember ? Locale.label("mobile.profileEdit.submitForApproval") : Locale.label("mobile.profileEdit.saveChanges")}
            </Button>
            <Button variant="outlined" onClick={closeProfileSheet} disabled={saving}>{Locale.label("common.cancel")}</Button>
          </>
        )}
      >
        {sheet === "name" && renderNameSheet()}
        {sheet === "contact" && renderContactSheet()}
        {sheet === "custom" && renderCustomSheet()}
        {sheet === "household" && renderHouseholdSheet()}
        {requiresApproval && hasChanges && (
          <Box sx={{ display: "flex", alignItems: "center", gap: "8px", mt: "16px" }}>
            <StatusBadge tone="warn">{Locale.label("mobile.screens.pending")}</StatusBadge>
            <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("mobile.profileEdit.pendingAfterSaving")}</Typography>
          </Box>
        )}
      </Sheet>

      <Dialog open={discardOpen} onClose={() => setDiscardOpen(false)}>
        <DialogTitle>{Locale.label("mobile.profileEdit.discardChangesTitle")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{Locale.label("mobile.profileEdit.discardChangesBody")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDiscardOpen(false)}>{Locale.label("mobile.screens.keep")}</Button>
          <Button color="error" onClick={handleCancel} data-testid="confirm-discard-changes">{Locale.label("mobile.profileEdit.discard")}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={closeSnack}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snack.severity} onClose={closeSnack} sx={{ width: "100%" }}>
          {snack.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};
