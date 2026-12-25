import { useEffect, useState } from "react";
import { Button, IconButton, Paper, Stack, TextField, Tooltip, Typography } from "@mui/material";
import DriveFileRenameOutlineIcon from "@mui/icons-material/DriveFileRenameOutline";
import CloseIcon from "@mui/icons-material/Close";
import { Locale } from "@churchapps/apphelper";
import type { ChatUserInterface } from "@/helpers/interfaces";
import { ChatHelper } from "@/helpers/ChatHelper";

interface Props {
  updateFunction: (name: string) => void;
  promptName?: boolean;
  embeddedUser?: ChatUserInterface;
}

export const ChatName = ({ updateFunction, promptName = false, embeddedUser }: Props) => {
  const [edit, setEdit] = useState(promptName);
  const [displayName, setDisplayName] = useState("");
  const currentName = embeddedUser && ChatHelper.displayName(embeddedUser);

  useEffect(() => { setEdit(promptName); }, [promptName]);

  const handleUpdate = () => {
    const name = displayName.trim();
    if (!name) {
      alert(Locale.label("video.chat.enterFullName"));
      return;
    }
    updateFunction(name);
    setEdit(false);
  };

  if (edit) {
    return (
      <TextField
        size="small"
        fullWidth
        id={embeddedUser ? undefined : "nameText2"}
        label={Locale.label("person.name")}
        name="displayName"
        placeholder={Locale.label("video.chat.namePlaceholder")}
        value={displayName}
        onChange={event => setDisplayName(event.target.value)}
        data-testid={embeddedUser ? "embedded-chat-name-input" : "chat-name-input"}
        sx={embeddedUser ? { mt: 0, mb: "4px" } : undefined}
        InputProps={{
          endAdornment: (
            <>
              <Button size="small" variant="contained" id={embeddedUser ? undefined : "setNameButton"} onClick={handleUpdate} data-testid="chat-name-update-button">
                {Locale.label("common.update")}
              </Button>
              {embeddedUser && <IconButton color="error" size="small" onClick={() => { setEdit(false); setDisplayName(""); }}><CloseIcon fontSize="small" /></IconButton>}
            </>
          )
        }}
      />
    );
  }

  if (!embeddedUser) {
    return <a href="about:blank" className="nav-link" onClick={event => { event.preventDefault(); setEdit(true); }} data-testid="edit-name-button">{Locale.label("video.chat.changeName")}</a>;
  }
  if (!currentName?.trim() || currentName === "Anonymous") {
    return (
      <Button fullWidth size="small" startIcon={<DriveFileRenameOutlineIcon fontSize="small" />} onClick={() => setEdit(true)} sx={{ borderRadius: 0, height: "25px" }} data-testid="edit-name-button">
        {Locale.label("video.chat.changeName")}
      </Button>
    );
  }
  return (
    <Paper elevation={0} sx={{ padding: "1px 10px" }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography fontSize={14} color="#1976d2" data-testid="chat-display-name">{currentName}</Typography>
        <Tooltip title={Locale.label("video.chat.updateName")} arrow placement="left">
          <IconButton size="small" color="primary" onClick={() => { setEdit(true); setDisplayName(currentName); }}>
            <DriveFileRenameOutlineIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Stack>
    </Paper>
  );
};
