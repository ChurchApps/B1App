import { useState } from "react";
import { Alert, Grid, TextField, Typography } from "@mui/material";
import { ApiHelper } from "@churchapps/apphelper";
import { InputBox } from "@churchapps/apphelper";
import { Locale } from "@churchapps/apphelper";
import { Permissions } from "@churchapps/helpers";
import { UserHelper } from "@churchapps/apphelper";
import type { LinkInterface } from "@churchapps/helpers";

interface Props {
  groupId: string;
  saveCallback?: () => void;
  forGroupLeader?: boolean;
}

interface LinkForm {
  text: string;
  url: string;
}

export function GroupLinkAdd({ forGroupLeader = false, ...props }: Props) {
  const [values, setValues] = useState<LinkForm>({ text: "", url: "" });
  const [submitted, setSubmitted] = useState(false);
  const [rootError, setRootError] = useState("");

  const fieldError = (name: keyof LinkForm, value: string) => {
    if (value) return "";
    return name === "text" ? Locale.label("groups.validate.linkText") : Locale.label("groups.validate.linkUrl");
  };
  const e = {
    text: submitted ? fieldError("text", values.text) : "",
    url: submitted ? fieldError("url", values.url) : ""
  };
  const summaryErrors: string[] = [];
  if (e.text) summaryErrors.push(e.text);
  if (e.url) summaryErrors.push(e.url);
  if (rootError) summaryErrors.push(rootError);

  const handleChange = (name: keyof LinkForm) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [name]: event.target.value }));
  };

  const handleSave = () => {
    setSubmitted(true);
    setRootError("");
    if (fieldError("text", values.text) || fieldError("url", values.url)) return;
    if (!UserHelper.checkAccess(Permissions.contentApi.content.edit)) {
      setRootError(Locale.label("groups.validate.unauthorized"));
      return;
    }
    const category = forGroupLeader ? "groupLeaderLink" : "groupLink";
    const link: LinkInterface = { category: category, url: values.url, linkType: "url", text: values.text, linkData: props.groupId, icon: "" };
    ApiHelper.post("/links", [link], "ContentApi").then(() => {
      setValues({ text: "", url: "" });
      setSubmitted(false);
      props.saveCallback?.();
    });
  };

  return (
    <InputBox headerIcon="description" headerText={Locale.label("groups.addLinks")} saveFunction={handleSave} saveText={Locale.label("groups.add")} data-testid="group-link-add-box">
      {summaryErrors.length > 0 && <Alert severity="error" sx={{ mb: 2 }} data-testid="group-link-errors">{summaryErrors.map((msg) => <div key={msg}>{msg}</div>)}</Alert>}
      <Typography sx={{ textIndent: 3, fontSize: "14px" }}>{Locale.label("groups.addLinksInfo")}</Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField fullWidth label={Locale.label("groups.linkText")} data-testid="group-link-text-input" aria-label={Locale.label("groups.linkTextLabel")} name="text" value={values.text} onChange={handleChange("text")} error={!!e.text} helperText={e.text || undefined} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField fullWidth label={Locale.label("groups.linkUrl")} data-testid="group-link-url-input" aria-label={Locale.label("groups.linkUrlLabel")} name="url" value={values.url} onChange={handleChange("url")} error={!!e.url} helperText={e.url || undefined} />
        </Grid>
      </Grid>
    </InputBox>
  );
}
