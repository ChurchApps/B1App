import { type ReactNode, useContext, useState } from "react";
import { Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { ApiHelper, Locale, UserHelper } from "@churchapps/apphelper";
import type { UserInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { Eyebrow, KeyValues, PlateSection, Sheet, TextLink } from "../kit";
import { mobileTheme } from "../mobileTheme";
import { fieldStack, type Notify } from "./profileFields";

const tc = mobileTheme.colors;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emptyPasswords = { currentPassword: "", newPassword: "", confirmPassword: "" };

interface AccountSectionProps {
  title: string;
  children: ReactNode;
  notify: Notify;
  validate: () => string;
  /** Return a label to show in place of `success`. */
  save: () => Promise<string | void>;
  success: string;
  failure: string;
  disabled?: boolean;
  showSave?: boolean;
}

function AccountSection({ title, children, notify, validate, save, success, failure, disabled, showSave = true }: AccountSectionProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const message = validate();
    setError(message);
    if (message) return;
    setSaving(true);
    try {
      const message = await save();
      notify(Locale.label(message || success), "success");
    } catch (err) {
      notify((err as Error | undefined)?.message || Locale.label(failure), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box component="section" sx={fieldStack} onChangeCapture={() => setError("")}>
      <Eyebrow component="h3">{Locale.label(title)}</Eyebrow>
      {children}
      {error && <Typography sx={{ fontSize: 13, color: tc.error }}>{error}</Typography>}
      {showSave && (
        <Button variant="contained" onClick={submit} disabled={saving || disabled} sx={{ alignSelf: "flex-start" }}>
          {saving ? <CircularProgress size={20} sx={{ color: "inherit" }} /> : Locale.label("common.save")}
        </Button>
      )}
    </Box>
  );
}

export function ProfileAccount({ notify }: { notify: Notify }) {
  const context = useContext(UserContext);
  const user = context?.user;
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState(user?.firstName || "");
  const [lastName, setLastName] = useState(user?.lastName || "");
  const [email, setEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [passwords, setPasswords] = useState(emptyPasswords);
  const { currentPassword, newPassword, confirmPassword } = passwords;

  const updateAccount = (changes: Pick<UserInterface, "firstName" | "lastName" | "email">, jwt?: string) => {
    const current = UserHelper.user;
    if (!current || current.id !== user?.id) return;
    UserHelper.user = { ...current, ...changes };
    context?.setUser(UserHelper.user);
    if (jwt && UserHelper.currentUserChurch) UserHelper.currentUserChurch.jwt = jwt;
  };

  const saveName = async () => {
    const name = { firstName: firstName.trim(), lastName: lastName.trim() };
    await ApiHelper.post("/users/setDisplayName", name, "MembershipApi");
    updateAccount(name);
    setFirstName((current) => current === firstName ? name.firstName : current);
    setLastName((current) => current === lastName ? name.lastName : current);
  };

  // The Api emails a code to the new address and only changes the login once it comes back.
  const awaitingCode = !!codeSentTo && codeSentTo === email.trim();
  const saveEmail = async () => {
    const trimmed = email.trim();
    const code = awaitingCode ? { code: emailCode.trim() } : {};
    const result: UserInterface & { codeSent?: boolean } = await ApiHelper.post("/users/updateEmail", { email: trimmed, ...code }, "MembershipApi");
    setEmailCode("");
    if (result?.codeSent) {
      setCodeSentTo(trimmed);
      return "mobile.profileEdit.emailCodeSent";
    }
    setCodeSentTo("");
    updateAccount({ email: result?.email || trimmed }, result?.jwt);
    setEmail((current) => current === email ? "" : current);
  };

  const validatePassword = () => {
    if (!currentPassword) return Locale.label("mobile.profileEdit.currentPasswordRequired");
    if (newPassword.length < 8) return Locale.label("mobile.profileEdit.passwordMinLength");
    if (newPassword !== confirmPassword) return Locale.label("mobile.profileEdit.passwordsDoNotMatch");
    return "";
  };

  const savePassword = async () => {
    await ApiHelper.post("/users/updatePassword", { currentPassword, newPassword }, "MembershipApi");
    setPasswords(emptyPasswords);
  };

  const title = Locale.label("mobile.screens.tabAccount");
  const edit = <TextLink data-testid="profile-edit-account" onClick={() => setOpen(true)}>{Locale.label("mobile.details.edit")}</TextLink>;
  return (
    <>
      <PlateSection title={title} action={edit}>
        <KeyValues
          items={[
            { label: Locale.label("mobile.profileEdit.signIn"), value: user?.email || "—" },
            { label: Locale.label("mobile.screens.passwordLabel"), value: "••••••••" },
            { label: Locale.label("mobile.profileEdit.displayName"), value: [user?.firstName, user?.lastName].filter(Boolean).join(" ") }
          ]}
        />
      </PlateSection>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <Box sx={{ display: "flex", flexDirection: "column", "& > section + section": { borderTop: `1px solid ${tc.border}` }, "& > section": { py: "16px" }, "& > section:first-of-type": { pt: "6px" } }}>
          <AccountSection
            title="mobile.profileEdit.displayName"
            notify={notify}
            validate={() => firstName.trim() && lastName.trim() ? "" : Locale.label("mobile.profileEdit.nameRequired")}
            save={saveName}
            success="mobile.screens.displayNameUpdated"
            failure="mobile.screens.couldNotUpdateDisplayName"
            showSave={firstName !== (user?.firstName || "") || lastName !== (user?.lastName || "")}
          >
            <TextField label={Locale.label("person.firstName")} value={firstName} onChange={(event) => setFirstName(event.target.value)} fullWidth />
            <TextField label={Locale.label("person.lastName")} value={lastName} onChange={(event) => setLastName(event.target.value)} fullWidth />
          </AccountSection>
          <AccountSection
            title="mobile.profileEdit.changeEmail"
            notify={notify}
            validate={() => {
              if (!emailRegex.test(email.trim())) return Locale.label("mobile.profileEdit.invalidEmail");
              return awaitingCode && !/^\d{6}$/.test(emailCode.trim()) ? Locale.label("mobile.profileEdit.emailCodeRequired") : "";
            }}
            save={saveEmail}
            success="mobile.screens.emailUpdated"
            failure="mobile.screens.couldNotUpdateEmail"
            disabled={!email.trim()}
          >
            <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("person.email")}: {user?.email || "—"}</Typography>
            <TextField label={Locale.label("mobile.screens.newEmail")} value={email} onChange={(event) => setEmail(event.target.value)} type="email" inputProps={{ inputMode: "email", autoComplete: "email" }} fullWidth />
            {awaitingCode && (
              <>
                <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("mobile.profileEdit.emailCodeSent")}</Typography>
                <TextField label={Locale.label("mobile.profileEdit.emailCode")} value={emailCode} onChange={(event) => setEmailCode(event.target.value)} inputProps={{ inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6, "data-testid": "profile-email-code" }} fullWidth />
                <TextLink onClick={() => { setCodeSentTo(""); setEmailCode(""); }}>{Locale.label("mobile.profileEdit.emailCodeAgain")}</TextLink>
              </>
            )}
          </AccountSection>
          <AccountSection
            title="mobile.profileEdit.changePassword"
            notify={notify}
            validate={validatePassword}
            save={savePassword}
            success="mobile.screens.passwordUpdated"
            failure="mobile.screens.couldNotUpdatePassword"
            disabled={!currentPassword || !newPassword || !confirmPassword}
          >
            {(["currentPassword", "newPassword", "confirmPassword"] as const).map((field) => (
              <TextField
                key={field}
                label={Locale.label(`mobile.screens.${field}`)}
                value={passwords[field]}
                onChange={(event) => setPasswords({ ...passwords, [field]: event.target.value })}
                type="password"
                autoComplete={field === "currentPassword" ? "current-password" : "new-password"}
                fullWidth
              />
            ))}
            <Typography sx={{ fontSize: 12.5, color: tc.textSecondary }}>{Locale.label("mobile.profileEdit.passwordMinLength")}</Typography>
          </AccountSection>
        </Box>
      </Sheet>
    </>
  );
}
