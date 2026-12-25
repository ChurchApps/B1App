"use client";

import { type MouseEvent, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Menu, MenuItem, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import type { MessageInterface } from "@churchapps/helpers";
import { Sheet } from "./kit";
import { mobileTheme } from "./mobileTheme";

type Message = Pick<MessageInterface, "id" | "personId" | "content">;

interface Options {
  scope: "group" | "details";
  personId?: string;
  setDraft: (value: string) => void;
  refresh: () => Promise<unknown>;
  setError: (message: string) => void;
}

export function useMessageActions({ scope, personId, setDraft, refresh, setError }: Options) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; message: Message } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string>();
  const group = scope === "group";
  const label = (key: string) => Locale.label(`mobile.${scope}.${key}`);
  const iconStyle = { fontSize: 18, mr: 1, color: mobileTheme.colors.textSecondary };
  const Edit = group ? EditOutlinedIcon : EditIcon;

  const actionHandlers = (message: Message) => ({
    onMouseDown: (event: MouseEvent) => event.preventDefault(),
    onClick: (event: MouseEvent<HTMLElement>) => setMenu({ el: event.currentTarget, message })
  });

  const editMessage = (message: Message) => {
    setEditingId(message.id || null);
    setDraft(message.content || "");
    setMenu(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };

  const closeDialog = () => setPendingDelete(undefined);
  const deleteMessage = async () => {
    closeDialog();
    if (!pendingDelete) return;
    try {
      await ApiHelper.delete("/messages/" + pendingDelete, "MessagingApi");
      if (editingId === pendingDelete) cancelEdit();
      await refresh();
    } catch {
      setError(Locale.label("mobile.details.deleteFailed"));
    }
  };

  const buttons = (
    <>
      <Button variant={group ? "outlined" : "text"} onClick={closeDialog}>{label("cancel")}</Button>
      <Button variant={group ? "contained" : "text"} color="error" onClick={deleteMessage} autoFocus>{label("delete")}</Button>
    </>
  );

  const actions = (
    <>
      <Menu
        anchorEl={menu?.el || null}
        open={!!menu}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {menu && menu.message.personId === personId && (
          <MenuItem onClick={() => editMessage(menu.message)}>
            <Edit sx={iconStyle} />
            {label("edit")}
          </MenuItem>
        )}
        <MenuItem onClick={() => { setPendingDelete(menu?.message.id); setMenu(null); }}>
          <DeleteOutlineIcon sx={iconStyle} />
          {label("delete")}
        </MenuItem>
      </Menu>
      {group
        ? (
          <Sheet open={!!pendingDelete} onClose={closeDialog} title={label("confirmDeleteTitle")} maxWidth="xs" actions={buttons}>
            <Typography sx={{ color: mobileTheme.colors.textSecondary }}>{label("confirmDeleteMessage")}</Typography>
          </Sheet>
        )
        : (
          <Dialog open={!!pendingDelete} onClose={closeDialog}>
            <DialogTitle>{label("confirmDeleteTitle")}</DialogTitle>
            <DialogContent><DialogContentText>{label("confirmDeleteMessage")}</DialogContentText></DialogContent>
            <DialogActions>{buttons}</DialogActions>
          </Dialog>
        )}
    </>
  );

  return { editingId, editMessage, cancelEdit, actionHandlers, actions };
}
