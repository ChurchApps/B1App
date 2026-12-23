"use client";
import React, { useEffect, useState } from "react";
import { Avatar, Button, Icon, Box, Typography, TextField, IconButton, MenuItem } from "@mui/material";
import { ApiHelper, ImageEditor } from "@churchapps/apphelper";
import { Locale } from "@churchapps/apphelper";
import { DEFAULT_TITLES, parseTitleOptions } from "@/helpers/TitleOptions";
import { HeaderSection, HeaderIconContainer, HeaderImage, CheckinCard, colors } from "./CheckinStyles";
import { gradeLabel } from "@/helpers/valueLabels";

interface GuestMember {
  title?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  householdRole?: string;
  birthDate?: string;
  gender?: string;
  grade?: string;
  photo?: string;
}

interface GuestAddress {
  address1: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
}

type FieldMode = "off" | "optional" | "required";
type FieldKey = "title" | "email" | "phone" | "householdRole" | "address" | "birthDate" | "gender" | "maritalStatus" | "grade" | "comments" | "photo";
type FieldModes = Record<FieldKey, FieldMode>;

// Matches the Api default, so the form looks like it always has until the church changes the checklist.
const DEFAULT_MODES: FieldModes = { title: "off", email: "optional", phone: "optional", householdRole: "optional", address: "off", birthDate: "off", gender: "off", maritalStatus: "off", grade: "off", comments: "off", photo: "off" };
const GENDERS = ["Unspecified", "Male", "Female"];
// The first person heads the household; everyone after them picks one of these.
const HOUSEHOLD_ROLES = ["Spouse", "Child", "Other"];
const MARITAL_STATUSES = ["Unknown", "Single", "Married", "Divorced", "Widowed"];
const GRADES = [
  "PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "Graduated"
];
const emptyMember = (lastName = ""): GuestMember => ({ title: "", firstName: "", lastName, email: "", phone: "", householdRole: "", birthDate: "", gender: "", grade: "", photo: "" });

interface Props {
  churchId: string;
  imageUrl?: string;
}

export function GuestRegister({ churchId, imageUrl }: Props) {
  const [members, setMembers] = useState<GuestMember[]>([emptyMember(), emptyMember()]);
  const [address, setAddress] = useState<GuestAddress>({ address1: "", address2: "", city: "", state: "", zip: "" });
  const [maritalStatus, setMaritalStatus] = useState("");
  const [comments, setComments] = useState("");
  // The church's own guidance for the Comments box (B1Admin > Mobile > Check-In).
  const [commentsPrompt, setCommentsPrompt] = useState("");
  const [modes, setModes] = useState<FieldModes>(DEFAULT_MODES);
  const [titles, setTitles] = useState<string[]>(DEFAULT_TITLES);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState("");
  // The member whose photo is open in the cropper.
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!churchId) return;
    ApiHelper.getAnonymous("/people/guest-register/options?churchId=" + encodeURIComponent(churchId), "MembershipApi")
      .then((data: Partial<FieldModes>) => { if (data && typeof data === "object") setModes({ ...DEFAULT_MODES, ...data }); })
      .catch(() => { /* keep the default form */ });
    // The church's own title list (Manage Church > Custom Fields in B1Admin) and Comments prompt.
    ApiHelper.getAnonymous("/settings/public/" + encodeURIComponent(churchId), "MembershipApi")
      .then((settings: Record<string, string>) => {
        setTitles(parseTitleOptions(settings?.titleOptions));
        setCommentsPrompt(settings?.guestRegistrationCommentsPrompt || "");
      })
      .catch(() => { /* keep the default titles and no prompt */ });
  }, [churchId]);

  const on = (key: FieldKey) => modes[key] !== "off";
  const required = (key: FieldKey) => modes[key] === "required";

  const updateMember = (index: number, field: keyof GuestMember, value: string) => {
    const updated = [...members];
    updated[index] = { ...updated[index], [field]: value };
    setMembers(updated);
  };

  const addMember = () => {
    if (members.length >= 10) return;
    const lastName = members[0]?.lastName || "";
    setMembers([...members, emptyMember(lastName)]);
  };

  const removeMember = (index: number) => {
    if (members.length <= 1) return;
    setMembers(members.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    setError("");
    for (const m of members) {
      if (!m.firstName.trim() || !m.lastName.trim()) {
        setError(Locale.label("checkin.guestRegister.validate.namesRequired"));
        return;
      }
    }
    const primary = members[0];
    const missingRequired = (required("email") && !primary.email?.trim())
      || (required("phone") && !primary.phone?.trim())
      || (required("address") && (!address.address1.trim() || !address.city.trim() || !address.state.trim() || !address.zip.trim()))
      || (required("maritalStatus") && !maritalStatus)
      || (required("comments") && !comments.trim())
      || (required("photo") && !primary.photo)
      || members.some((m, i) => (required("title") && !m.title) || (i > 0 && required("householdRole") && !m.householdRole) || (required("birthDate") && !m.birthDate) || (required("gender") && !m.gender) || (required("grade") && !m.grade));
    if (missingRequired) {
      setError(Locale.label("checkin.guestRegister.validate.fieldsRequired"));
      return;
    }

    setIsSubmitting(true);
    try {
      // Only the fields the church included are sent.
      const payload = {
        churchId,
        members: members.map((m, i) => ({
          title: (on("title") && m.title) || undefined,
          firstName: m.firstName.trim(),
          lastName: m.lastName.trim(),
          email: (on("email") && m.email?.trim()) || undefined,
          phone: (on("phone") && m.phone?.trim()) || undefined,
          householdRole: (i > 0 && on("householdRole") && m.householdRole) || undefined,
          birthDate: (on("birthDate") && m.birthDate) || undefined,
          gender: (on("gender") && m.gender) || undefined,
          grade: (on("grade") && m.grade) || undefined,
          photo: (on("photo") && m.photo) || undefined
        })),
        address: on("address") ? {
          address1: address.address1.trim(),
          address2: address.address2.trim(),
          city: address.city.trim(),
          state: address.state.trim(),
          zip: address.zip.trim()
        } : undefined,
        maritalStatus: (on("maritalStatus") && maritalStatus) || undefined,
        comments: (on("comments") && comments.trim()) || undefined
      };
      await ApiHelper.postAnonymous("/people/guest-register", payload, "MembershipApi");
      setIsComplete(true);
    } catch {
      setError(Locale.label("checkin.guestRegister.registrationFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isComplete) {
    return (
      <>
        <HeaderSection>
          {imageUrl
            ? <HeaderImage src={imageUrl} alt="" data-testid="guest-register-header-photo" />
            : <HeaderIconContainer>
              <Icon sx={{ fontSize: 48, color: colors.success }}>check_circle</Icon>
            </HeaderIconContainer>}
          <Typography variant="h4" component="h1" sx={{ color: colors.textPrimary, fontWeight: 700, marginBottom: 1 }}>
            {Locale.label("checkin.guestRegister.complete.title")}
          </Typography>
          <Typography variant="body1" sx={{ color: colors.textSecondary }}>
            {Locale.label("checkin.guestRegister.complete.message")}
          </Typography>
        </HeaderSection>
      </>
    );
  }

  return (
    <>
      <HeaderSection>
        {imageUrl
          ? <HeaderImage src={imageUrl} alt="" data-testid="guest-register-header-photo" />
          : <HeaderIconContainer>
            <Icon sx={{ fontSize: 48, color: colors.primary }}>person_add</Icon>
          </HeaderIconContainer>}
        <Typography variant="h4" component="h1" sx={{ color: colors.textPrimary, fontWeight: 700, marginBottom: 1 }}>
          {Locale.label("checkin.guestRegister.title")}
        </Typography>
        <Typography variant="body1" sx={{ color: colors.textSecondary }}>
          {Locale.label("checkin.guestRegister.subtitle")}
        </Typography>
      </HeaderSection>

      {members.map((member, index) => (
        <CheckinCard key={index} sx={{ padding: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 1 }}>
            <Typography variant="h6" sx={{ color: colors.textPrimary, fontWeight: 600 }}>
              {index === 0 ? Locale.label("checkin.guestRegister.primaryContact") : Locale.label("checkin.guestRegister.familyMember").replace("{}", String(index + 1))}
            </Typography>
            {index > 0 && (
              <IconButton size="small" onClick={() => removeMember(index)}>
                <Icon sx={{ color: colors.textSecondary }}>close</Icon>
              </IconButton>
            )}
          </Box>
          <Box sx={{ display: "flex", gap: 2, marginBottom: 1 }}>
            {on("title") && (
              <TextField
                select
                label={Locale.label("checkin.guestRegister.personTitle")}
                value={member.title}
                onChange={(e) => updateMember(index, "title", e.target.value)}
                size="small"
                required={required("title")}
                sx={{ minWidth: 110 }}
              >
                <MenuItem value="">&nbsp;</MenuItem>
                {titles.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            )}
            <TextField
              label={Locale.label("person.firstName")}
              value={member.firstName}
              onChange={(e) => updateMember(index, "firstName", e.target.value)}
              size="small"
              required
              fullWidth
            />
            <TextField
              label={Locale.label("person.lastName")}
              value={member.lastName}
              onChange={(e) => updateMember(index, "lastName", e.target.value)}
              size="small"
              required
              fullWidth
            />
          </Box>
          {(on("email") || on("phone") || (index > 0 && on("householdRole"))) && (
            <Box sx={{ display: "flex", gap: 2, marginBottom: 1 }}>
              {index > 0 && on("householdRole") && (
                <TextField
                  select
                  label={Locale.label("checkin.guestRegister.householdRole")}
                  value={member.householdRole}
                  onChange={(e) => updateMember(index, "householdRole", e.target.value)}
                  size="small"
                  required={required("householdRole")}
                  fullWidth
                >
                  {HOUSEHOLD_ROLES.map(r => <MenuItem key={r} value={r}>{Locale.label("checkin.guestRegister.householdRoles." + r)}</MenuItem>)}
                </TextField>
              )}
              {on("email") && (
                <TextField
                  label={Locale.label("person.email")}
                  type="email"
                  value={member.email}
                  onChange={(e) => updateMember(index, "email", e.target.value)}
                  size="small"
                  required={index === 0 && required("email")}
                  fullWidth
                />
              )}
              {on("phone") && (
                <TextField
                  label={Locale.label("checkin.guestRegister.phone")}
                  type="tel"
                  value={member.phone}
                  onChange={(e) => updateMember(index, "phone", e.target.value)}
                  size="small"
                  required={index === 0 && required("phone")}
                  fullWidth
                />
              )}
            </Box>
          )}
          {(on("birthDate") || on("gender") || on("grade")) && (
            <Box sx={{ display: "flex", gap: 2, marginBottom: 1 }}>
              {on("birthDate") && (
                <TextField
                  label={Locale.label("checkin.guestRegister.birthDate")}
                  type="date"
                  value={member.birthDate}
                  onChange={(e) => updateMember(index, "birthDate", e.target.value)}
                  size="small"
                  required={required("birthDate")}
                  fullWidth
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              )}
              {on("gender") && (
                <TextField
                  select
                  label={Locale.label("checkin.guestRegister.gender")}
                  value={member.gender}
                  onChange={(e) => updateMember(index, "gender", e.target.value)}
                  size="small"
                  required={required("gender")}
                  fullWidth
                >
                  {GENDERS.map(g => <MenuItem key={g} value={g}>{Locale.label("checkin.guestRegister.genders." + g)}</MenuItem>)}
                </TextField>
              )}
              {on("grade") && (
                <TextField
                  select
                  label={Locale.label("checkin.guestRegister.grade")}
                  value={member.grade}
                  onChange={(e) => updateMember(index, "grade", e.target.value)}
                  size="small"
                  required={required("grade")}
                  fullWidth
                >
                  {GRADES.map(g => <MenuItem key={g} value={g}>{gradeLabel(g)}</MenuItem>)}
                </TextField>
              )}
            </Box>
          )}
          {on("photo") && (
            <Box sx={{ marginBottom: 1 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                {member.photo && <Avatar src={member.photo} variant="rounded" alt="" sx={{ width: 64, height: 48 }} data-testid={"guest-photo-" + index} />}
                {photoIndex !== index && (
                  <Button variant="outlined" size="small" startIcon={<Icon>photo_camera</Icon>} onClick={() => setPhotoIndex(index)} sx={{ borderRadius: 2, color: colors.primary, borderColor: colors.primary }}>
                    {Locale.label(member.photo ? "checkin.guestRegister.changePhoto" : "checkin.guestRegister.addPhoto")}
                  </Button>
                )}
                {member.photo && photoIndex !== index && (
                  <Button size="small" onClick={() => updateMember(index, "photo", "")} sx={{ color: colors.textSecondary }}>
                    {Locale.label("checkin.guestRegister.removePhoto")}
                  </Button>
                )}
              </Box>
              {photoIndex === index && (
                <ImageEditor
                  title={Locale.label("checkin.guestRegister.photo")}
                  photoUrl={member.photo || ""}
                  aspectRatio={4 / 3}
                  hideDelete
                  onUpdate={(dataUrl) => { if (dataUrl) { updateMember(index, "photo", dataUrl); setPhotoIndex(null); } }}
                  onCancel={() => setPhotoIndex(null)}
                />
              )}
            </Box>
          )}
          {index === 0 && on("maritalStatus") && (
            <Box sx={{ marginBottom: 1 }}>
              <TextField
                select
                label={Locale.label("checkin.guestRegister.maritalStatus")}
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value)}
                size="small"
                required={required("maritalStatus")}
                fullWidth
              >
                {MARITAL_STATUSES.map(m => <MenuItem key={m} value={m}>{Locale.label("checkin.guestRegister.maritalStatuses." + m)}</MenuItem>)}
              </TextField>
            </Box>
          )}
          {index === 0 && on("address") && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Typography variant="subtitle2" sx={{ color: colors.textSecondary }}>{Locale.label("checkin.guestRegister.address")}</Typography>
              <TextField label={Locale.label("checkin.guestRegister.address1")} value={address.address1} onChange={(e) => setAddress({ ...address, address1: e.target.value })} size="small" required={required("address")} fullWidth />
              <TextField label={Locale.label("checkin.guestRegister.address2")} value={address.address2} onChange={(e) => setAddress({ ...address, address2: e.target.value })} size="small" fullWidth />
              <Box sx={{ display: "flex", gap: 2 }}>
                <TextField label={Locale.label("checkin.guestRegister.city")} value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} size="small" required={required("address")} fullWidth />
                <TextField label={Locale.label("checkin.guestRegister.state")} value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} size="small" required={required("address")} sx={{ maxWidth: 110 }} />
                <TextField label={Locale.label("checkin.guestRegister.zip")} value={address.zip} onChange={(e) => setAddress({ ...address, zip: e.target.value })} size="small" required={required("address")} sx={{ maxWidth: 130 }} />
              </Box>
            </Box>
          )}
        </CheckinCard>
      ))}

      <Box sx={{ marginBottom: 2 }}>
        <Button
          variant="outlined"
          onClick={addMember}
          startIcon={<Icon>add</Icon>}
          disabled={members.length >= 10}
          sx={{ borderRadius: 2, color: colors.primary, borderColor: colors.primary }}
        >
          {Locale.label("checkin.guestRegister.addFamilyMember")}
        </Button>
      </Box>

      {on("comments") && (
        <CheckinCard sx={{ padding: 2 }}>
          <TextField
            label={Locale.label("checkin.guestRegister.comments")}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            size="small"
            required={required("comments")}
            multiline
            minRows={3}
            fullWidth
            placeholder={commentsPrompt || undefined}
            slotProps={{ htmlInput: { maxLength: 1000 }, ...(commentsPrompt ? { inputLabel: { shrink: true } } : {}) }}
          />
        </CheckinCard>
      )}

      {error && (
        <Typography sx={{ color: "error.main", marginBottom: 2 }}>{error}</Typography>
      )}

      <Button
        fullWidth
        size="large"
        variant="contained"
        onClick={handleSubmit}
        disabled={isSubmitting}
        startIcon={<Icon>{isSubmitting ? "hourglass_empty" : "how_to_reg"}</Icon>}
        sx={{
          backgroundColor: colors.primary,
          borderRadius: 3,
          height: 56,
          fontWeight: 700,
          fontSize: 16,
          boxShadow: `0 2px 4px ${colors.primary}33`,
          "&:hover": { backgroundColor: colors.primaryHover }
        }}
      >
        {isSubmitting ? Locale.label("checkin.guestRegister.registering") : Locale.label("login.register")}
      </Button>
    </>
  );
}
