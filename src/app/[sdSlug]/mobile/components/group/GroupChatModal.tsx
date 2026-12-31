"use client";

import React from "react";
import Link from "next/link";
import { Box, Button, CircularProgress, Dialog, IconButton, Menu, MenuItem, Snackbar, TextField, Typography } from "@mui/material";
import AddReactionOutlinedIcon from "@mui/icons-material/AddReactionOutlined";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import SendIcon from "@mui/icons-material/Send";
import { ApiHelper, Locale, PersonHelper, UserHelper } from "@churchapps/apphelper";
import { SubscriptionToggle, SUBSCRIPTION_MESSAGE_TYPE } from "@churchapps/apphelper";
import type { ConversationInterface as Conversation, MessageInterface as Message, PersonInterface } from "@churchapps/helpers";
import { mobileTheme } from "../mobileTheme";
import { Eyebrow, PersonAvatar, QuietEmpty, TextLink } from "../kit";
import { enterSends, formatMessageTime } from "../util";
import { useFormattingShortcuts } from "../FormattingPopup";
import { ChatMessageContent } from "../MarkdownMessage";
import { useMessageActions } from "../useMessageActions";
import { ChatAttachButton } from "../ChatAttachButton";
import { attachmentPreview } from "../../helpers/chatAttachments";
import { useConversationRoom } from "../../hooks/useConversationRoom";
import { apiGetList } from "@/helpers/apiGetList";

export type ChatSubTab = "discussions" | "announcements" | "notes";

type ContentType = "group" | "groupAnnouncement" | "groupNote";

const REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "🙏", "😮"];

interface Props {
  open: boolean;
  groupId: string;
  groupName?: string;
  isLeader?: boolean;
  // Per-group feed toggles set by staff in B1Admin; the Api enforces them on post.
  discussionsEnabled?: boolean;
  announcementsEnabled?: boolean;
  initialSubTab?: ChatSubTab;
  onClose: () => void;
}

export const GroupChatModal = ({
  open,
  groupId,
  groupName,
  isLeader = false,
  discussionsEnabled = true,
  announcementsEnabled = true,
  initialSubTab = "discussions",
  onClose
}: Props) => {
  const tc = mobileTheme.colors;
  const [requestedTab, setSubTab] = React.useState<ChatSubTab>(initialSubTab);
  // A disabled feed can never be the active one, whatever the caller or a stale deep link asked for.
  // Leader notes are their own private feed (ChurchAppsSupport#1199): never mixed with the chat tabs.
  const subTab: ChatSubTab =
    requestedTab === "notes" ? (isLeader ? "notes" : "discussions")
      : requestedTab === "discussions" && !discussionsEnabled ? "announcements"
        : requestedTab === "announcements" && !announcementsEnabled ? "discussions"
          : requestedTab;
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const composerRef = React.useRef<HTMLTextAreaElement | null>(null);
  const { onKeyDown: onFormatKeyDown, popup: formattingPopup } = useFormattingShortcuts(composerRef, draft, setDraft);
  const [sending, setSending] = React.useState(false);
  const [people, setPeople] = React.useState<Record<string, PersonInterface>>({});
  const [hasAnnouncements, setHasAnnouncements] = React.useState(false);
  const [latestAnnouncement, setLatestAnnouncement] = React.useState<Message | null>(null);
  const [reactAnchor, setReactAnchor] = React.useState<{ el: HTMLElement; message: Message } | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [loadedType, setLoadedType] = React.useState<string | null>(null);
  const loadSeqRef = React.useRef(0);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  // isMine flips only the caller's own highlight; inbound echoes don't change status.
  const applyReaction = React.useCallback((messageId: string, emoji: string, added: boolean, isMine: boolean) => {
    setConversations((prev) => prev.map((c) => ({
      ...c,
      messages: (c.messages || []).map((m) => {
        if (m.id !== messageId) return m;
        const reactions = [...(m.reactions || [])];
        const i = reactions.findIndex((r) => r.emoji === emoji);
        if (added) {
          if (i >= 0) reactions[i] = { ...reactions[i], count: reactions[i].count + 1, mine: isMine ? true : reactions[i].mine };
          else reactions.push({ emoji, count: 1, mine: isMine });
        } else if (i >= 0) {
          const nc = reactions[i].count - 1;
          if (nc <= 0) reactions.splice(i, 1);
          else reactions[i] = { ...reactions[i], count: nc, mine: isMine ? false : reactions[i].mine };
        }
        return { ...m, reactions };
      })
    })));
  }, []);

  const currentContentType: ContentType = subTab === "notes" ? "groupNote" : subTab === "announcements" ? "groupAnnouncement" : "group";
  const canPost = subTab === "discussions" || isLeader;

  React.useEffect(() => {
    if (open) setSubTab(initialSubTab);
  }, [open, initialSubTab]);

  const loadPeople = React.useCallback(async (ids: Set<string>) => {
    if (!ids.size) return;
    const people = await apiGetList<PersonInterface>(`/people/basic?ids=${[...ids].join(",")}`, "MembershipApi").catch(() => []);
    const byId: Record<string, PersonInterface> = {};
    for (const person of people) {
      if (person.id) byId[person.id] = person;
    }
    if (people.length) setPeople(previous => ({ ...previous, ...byId }));
  }, []);

  const loadAnnouncementsPreflight = React.useCallback(async () => {
    if (!groupId || !open) return;
    const data = await apiGetList<Conversation>(`/conversations/messages/groupAnnouncement/${groupId}?page=1&limit=1`, "MessagingApi").catch(() => []);
    const latest = data.flatMap(c => c.messages || []).find(m => m.messageType !== SUBSCRIPTION_MESSAGE_TYPE) || null;
    setLatestAnnouncement(latest);
    setHasAnnouncements(isLeader || !!latest);
    if (latest?.personId) await loadPeople(new Set([latest.personId]));
  }, [groupId, isLeader, open, loadPeople]);

  const loadConversations = React.useCallback(async () => {
    if (!groupId) return;
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const list = await apiGetList<Conversation>(`/conversations/messages/${currentContentType}/${groupId}?page=1&limit=50`, "MessagingApi");
      if (seq !== loadSeqRef.current) return;
      setConversations(list);
      setLoadedType(currentContentType);
      const ids = new Set<string>();
      for (const conversation of list) {
        for (const message of conversation.messages || []) {
          if (message.personId) ids.add(message.personId);
        }
      }
      await loadPeople(ids);
    } catch {
      if (seq !== loadSeqRef.current) return;
      setConversations([]);
      setLoadedType(null);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [groupId, currentContentType, loadPeople]);

  React.useEffect(() => {
    if (open) loadConversations();
  }, [open, subTab, loadConversations]);

  React.useEffect(() => {
    if (open) loadAnnouncementsPreflight();
  }, [open, loadAnnouncementsPreflight]);

  const conversationId = conversations[0]?.id;
  const myPersonId = UserHelper.person?.id;
  useConversationRoom(open ? conversationId : undefined, myPersonId, loadConversations, (id, emoji, added) => applyReaction(id, emoji, added, false));

  const allMessages = React.useMemo(() => {
    const flat = conversations.flatMap(c => c.messages || []);
    flat.sort((a, b) => {
      const ta = a.timeSent ? new Date(a.timeSent).getTime() : 0;
      const tb = b.timeSent ? new Date(b.timeSent).getTime() : 0;
      return ta - tb;
    });
    return flat;
  }, [conversations]);

  // Subscription marker rows are internal signals for NotificationHelper, not user-facing.
  const messages = React.useMemo(
    () => allMessages.filter((m) => m.messageType !== SUBSCRIPTION_MESSAGE_TYPE),
    [allMessages]
  );

  React.useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, loading]);

  const { editingId, cancelEdit, actionHandlers, actions } = useMessageActions({
    scope: "group",
    personId: myPersonId,
    setDraft,
    refresh: loadConversations,
    setError: setActionError
  });

  const createConversation = async () => {
    const topic = subTab === "notes" ? Locale.label("mobile.group.leaderNotes") : subTab === "announcements" ? Locale.label("mobile.group.announcements") : Locale.label("mobile.group.chat");
    const conversation: Conversation = {
      groupId,
      allowAnonymousPosts: false,
      contentType: currentContentType,
      contentId: groupId,
      title: Locale.label("mobile.group.groupChatTitle").replace("{}", groupName || Locale.label("mobile.components.group")).replace("{}", topic),
      visibility: "hidden"
    };
    const created: Conversation[] = await ApiHelper.post("/conversations", [conversation], "MessagingApi");
    return created?.[0]?.id;
  };

  const handleSend = async () => {
    const content = draft.trim();
    if (!content || !canPost || loadedType !== currentContentType) return;
    setSending(true);
    try {
      const thread = editingId ? conversationId : conversationId || await createConversation();
      if (!thread && !editingId) return;
      await ApiHelper.post("/messages", [{ id: editingId || undefined, conversationId: thread, content, personId: myPersonId }], "MessagingApi");
      cancelEdit();
      await loadConversations();
    } catch {
      setActionError(Locale.label("mobile.details.messageFailed"));
    } finally {
      setSending(false);
    }
  };

  // The feed only lists conversations that have messages, so remember one created for an upload that has not sent yet.
  const attachThread = React.useRef<{ type: ContentType; id?: string }>({ type: currentContentType });
  const ensureConversation = async () => {
    const previous = attachThread.current;
    const existing = conversationId || (previous.type === currentContentType ? previous.id : undefined);
    try {
      attachThread.current = { type: currentContentType, id: existing || await createConversation() };
      return attachThread.current.id;
    } catch {
      setActionError(Locale.label("mobile.details.messageFailed"));
      return undefined;
    }
  };

  const sendAttachment = async (link: string, thread: string) => {
    // The typed text goes along unless it belongs to another feed or to a message being edited by now.
    const text = !editingId && attachThread.current.type === currentContentType ? draft.trim() : "";
    setSending(true);
    try {
      await ApiHelper.post("/messages", [{ conversationId: thread, content: text ? `${text}\n\n${link}` : link, personId: myPersonId }], "MessagingApi");
      if (text) setDraft("");
      await loadConversations();
    } catch {
      setActionError(Locale.label("mobile.details.messageFailed"));
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (m: Message, emoji: string) => {
    setReactAnchor(null);
    if (!m.id) return;
    try {
      const res: { added?: boolean } = await ApiHelper.post(`/messages/${m.id}/reactions`, { emoji }, "MessagingApi");
      applyReaction(m.id, emoji, !!res?.added, true);
    } catch {
      /* ignore */
    }
  };

  const nameOf = (personId?: string) => (personId && people[personId]?.name?.display) || "";

  const renderMessages = () => (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "10px", py: "16px" }}>
      {messages.map((m, i) => {
        const isMine = m.personId === myPersonId;
        const p = m.personId ? people[m.personId] : undefined;
        const name = nameOf(m.personId);
        const prev = messages[i - 1];
        const showName = !isMine && (!prev || prev.personId !== m.personId);
        const profileHref = m.personId ? `/mobile/community/${m.personId}` : undefined;
        const sentAt = formatMessageTime(m.timeSent);
        const photo = p ? (() => { try { return PersonHelper.getPhotoUrl(p); } catch { return ""; } })() : "";
        const showActions = (isMine || isLeader) && !!m.id;
        const reactions = (m.reactions || []).filter((r) => r.count > 0);
        return (
          <Box key={m.id || `m-${i}`} sx={{ display: "flex", gap: "8px", alignItems: "flex-start", flexDirection: isMine ? "row-reverse" : "row" }}>
            {!isMine && (
              <Box sx={{ width: 32, flex: "none", pt: showName ? "22px" : 0 }}>
                {showName && (profileHref
                  ? <Box component={Link} href={profileHref} aria-label={name || undefined} data-testid="group-chat-sender-avatar" sx={{ display: "block", borderRadius: "50%" }}><PersonAvatar name={name} src={photo || undefined} size={32} /></Box>
                  : <PersonAvatar name={name} src={photo || undefined} size={32} />)}
              </Box>
            )}
            <Box sx={{ maxWidth: "78%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: isMine ? "flex-end" : "flex-start" }}>
              {showName && (
                <Typography sx={{ fontSize: 13.5, lineHeight: "19px", color: tc.textSecondary, mb: "4px" }}>
                  {name && profileHref
                    ? <Box component={Link} href={profileHref} data-testid="group-chat-sender-name" sx={{ color: "inherit", textDecoration: "none", fontWeight: 500, "&:hover": { textDecoration: "underline" } }}>{name}</Box>
                    : name}
                  {name && sentAt ? " · " : ""}
                  {sentAt}
                </Typography>
              )}
              <Box sx={{
                px: "12px",
                py: "8px",
                borderRadius: "14px",
                bgcolor: isMine ? tc.primary : tc.surface,
                color: isMine ? tc.onPrimary : tc.text,
                border: isMine ? 0 : `1px solid ${tc.border}`
              }}>
                <ChatMessageContent text={m.content || ""} sx={{ fontSize: 15, lineHeight: "21px" }} />
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", mt: "4px", flexDirection: isMine ? "row-reverse" : "row" }}>
                {reactions.map((r) => (
                  <Box
                    key={r.emoji}
                    component="button"
                    type="button"
                    aria-pressed={r.mine}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => handleToggleReaction(m, r.emoji)}
                    data-testid={`reaction-chip-${r.emoji}`}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      height: 24,
                      px: "8px",
                      borderRadius: 999,
                      cursor: "pointer",
                      font: "inherit",
                      fontSize: 12.5,
                      fontWeight: 600,
                      border: `1px solid ${r.mine ? tc.onChip : "transparent"}`,
                      bgcolor: tc.chip,
                      color: tc.onChip
                    }}
                  >
                    <span>{r.emoji}</span>
                    <span>{r.count}</span>
                  </Box>
                ))}
                {m.id && (
                  <IconButton
                    size="small"
                    aria-label={Locale.label("mobile.group.addReaction")}
                    onMouseDown={event => event.preventDefault()}
                    onClick={event => setReactAnchor({ el: event.currentTarget, message: m })}
                    data-testid={`react-add-${m.id}`}
                    sx={{ p: "2px", color: tc.textSecondary }}
                  >
                    <AddReactionOutlinedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                )}
                {showActions && (
                  <IconButton size="small" aria-label={Locale.label("mobile.group.messageActions")} {...actionHandlers(m)} data-testid={`message-actions-${m.id}`} sx={{ p: "2px", color: tc.textSecondary }}>
                    <MoreVertIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                )}
                {(isMine || !showName) && <Typography data-testid="message-time" sx={{ fontSize: 12, color: tc.textSecondary }}>{formatMessageTime(m.timeSent)}</Typography>}
              </Box>
            </Box>
          </Box>
        );
      })}
    </Box>
  );

  const showAnnouncementsFeed = announcementsEnabled && (isLeader || hasAnnouncements);
  const feedLabel = subTab === "notes" ? Locale.label("mobile.group.leaderNotes") : subTab === "announcements" ? Locale.label("mobile.group.announcements") : Locale.label("mobile.group.chat");
  const column = { width: "100%", maxWidth: 760, mx: "auto", px: "16px", boxSizing: "border-box" } as const;

  const renderStrip = () => {
    if (subTab === "discussions" && showAnnouncementsFeed) {
      return (
        <Box sx={{ ...column, py: "12px" }} data-testid="group-chat-announcement">
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", mb: "2px" }}>
            <Eyebrow component="p">{Locale.label("mobile.group.announcement")}</Eyebrow>
            <TextLink onClick={() => setSubTab("announcements")}>{Locale.label("mobile.group.allAnnouncements")}</TextLink>
          </Box>
          {latestAnnouncement ? (
            <>
              <Typography sx={{ fontSize: 15, lineHeight: "21px", fontWeight: 500, color: tc.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attachmentPreview(latestAnnouncement.content || "")}</Typography>
              <Typography sx={{ fontSize: 13.5, lineHeight: "19px", color: tc.textSecondary }}>{[nameOf(latestAnnouncement.personId), formatMessageTime(latestAnnouncement.timeSent)].filter(Boolean).join(" · ")}</Typography>
            </>
          ) : <QuietEmpty>{Locale.label("mobile.group.noAnnouncementsYet")}</QuietEmpty>}
        </Box>
      );
    }
    if (subTab === "announcements" && discussionsEnabled) {
      return (
        <Box sx={{ ...column, py: "10px" }}>
          <TextLink onClick={() => setSubTab("discussions")}><ArrowBackIcon sx={{ fontSize: 18 }} />{Locale.label("mobile.group.backToChat")}</TextLink>
        </Box>
      );
    }
    return null;
  };

  const strip = renderStrip();
  const titleId = React.useId();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      aria-labelledby={titleId}
      PaperProps={{ sx: { bgcolor: tc.background, backgroundImage: "none", display: "flex", flexDirection: "column", overflow: "hidden" } }}
    >
      <Box sx={{ bgcolor: tc.surface, borderBottom: `1px solid ${tc.border}`, pt: mobileTheme.safe.top }}>
        <Box sx={{ ...column, px: "4px", display: "flex", alignItems: "center", gap: "4px", minHeight: 56 }}>
          <IconButton onClick={onClose} aria-label={Locale.label("mobile.group.backTo").replace("{}", groupName || Locale.label("mobile.components.group"))} sx={{ color: tc.text }}>
            <ArrowBackIcon />
          </IconButton>
          <Box sx={{ flex: 1, minWidth: 0, pl: "4px" }}>
            <Typography data-testid="group-chat-feed-label" sx={{ fontSize: 11, lineHeight: "14px", fontWeight: 650, letterSpacing: "0.07em", textTransform: "uppercase", color: tc.eyebrow }}>
              {feedLabel}
            </Typography>
            <Typography id={titleId} component="h1" sx={{ fontSize: 17, lineHeight: "22px", fontWeight: 600, color: tc.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {groupName || Locale.label("mobile.group.groupChat")}
            </Typography>
          </Box>
          <SubscriptionToggle conversationId={conversationId} messages={allMessages} personId={myPersonId} />
        </Box>
      </Box>
      {strip && <Box sx={{ bgcolor: tc.surface, borderBottom: `1px solid ${tc.border}` }}>{strip}</Box>}
      <Box ref={scrollRef} data-chat-feed sx={{ flex: 1, overflow: "auto" }}>
        <Box sx={column}>
          {loading && (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
              <CircularProgress size={28} sx={{ color: tc.primary }} />
            </Box>
          )}
          {!loading && messages.length === 0 && (
            <Box sx={{ py: "32px", textAlign: "center" }}>
              <Typography sx={{ fontSize: 16, fontWeight: 600, color: tc.text }}>
                {subTab === "notes" ? Locale.label("mobile.group.noNotesYet") : subTab === "announcements" ? Locale.label("mobile.group.noAnnouncementsYet") : Locale.label("mobile.group.startTheConversation")}
              </Typography>
              <QuietEmpty>
                {subTab === "notes" ? Locale.label("mobile.group.notesPrivate")
                  : subTab === "announcements"
                    ? isLeader ? Locale.label("mobile.group.postAnnouncementBelow") : Locale.label("mobile.group.leadersCanPost")
                    : Locale.label("mobile.group.beFirstToShare")}
              </QuietEmpty>
            </Box>
          )}
          {!loading && messages.length > 0 && renderMessages()}
        </Box>
      </Box>
      <Box sx={{ bgcolor: tc.surface, borderTop: `1px solid ${tc.border}`, pb: mobileTheme.safe.bottom }}>
        {editingId && (
          <Box sx={{ ...column, pt: "8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <Typography sx={{ fontSize: 13.5, color: tc.textSecondary, fontWeight: 600 }}>{Locale.label("mobile.group.editingMessage")}</Typography>
            <TextLink onClick={cancelEdit}>{Locale.label("mobile.group.cancel")}</TextLink>
          </Box>
        )}
        {canPost ? (
          <Box sx={{ ...column, py: "8px", display: "flex", alignItems: "flex-end", gap: "8px" }}>
            <ChatAttachButton
              ensureConversation={ensureConversation}
              onAttached={sendAttachment}
              onError={setActionError}
              disabled={sending || loadedType !== currentContentType}
              hidden={!!editingId || subTab === "notes"}
            />
            {/* The format row sits under the box, not beside it. */}
            <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <TextField
                fullWidth
                size="small"
                placeholder={subTab === "notes" ? Locale.label("mobile.group.addNote") : subTab === "announcements" ? Locale.label("mobile.group.postAnnouncement") : Locale.label("mobile.group.sendAMessage")}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                inputRef={composerRef}
                onKeyDown={(e) => {
                  onFormatKeyDown(e);
                  if (e.key === "Enter" && !e.shiftKey && enterSends()) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                multiline
                maxRows={4}
                slotProps={{ input: { sx: { borderRadius: "8px", minHeight: 44 } }, htmlInput: { enterKeyHint: "enter" } }}
              />
              {formattingPopup}
            </Box>
            {/* Keep focus in the box so the format row under it does not vanish and move Send mid-tap. */}
            <Button variant="contained" onMouseDown={(e) => e.preventDefault()} onClick={handleSend} disabled={sending || !draft.trim()} aria-label={Locale.label("mobile.details.send")} sx={{ minWidth: 44, width: 44, height: 44, px: 0, flex: "none" }}>
              <SendIcon sx={{ fontSize: 20 }} />
            </Button>
          </Box>
        ) : (
          <Box sx={{ ...column, py: "14px" }}>
            <QuietEmpty sx={{ textAlign: "center", fontSize: 14 }}>{Locale.label("mobile.group.onlyLeadersPost", "Only group leaders can post announcements.")}</QuietEmpty>
          </Box>
        )}
      </Box>
      {actions}
      <Menu
        anchorEl={reactAnchor?.el || null}
        open={!!reactAnchor}
        onClose={() => setReactAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        transformOrigin={{ vertical: "bottom", horizontal: "center" }}
        MenuListProps={{ sx: { display: "flex", flexDirection: "row", py: 0.5, px: 0.5 } }}
      >
        {REACTION_EMOJIS.map((emoji) => (
          <MenuItem
            key={emoji}
            onClick={() => reactAnchor && handleToggleReaction(reactAnchor.message, emoji)}
            data-testid={`react-emoji-${emoji}`}
            sx={{ minWidth: 0, px: 1, fontSize: 22, borderRadius: "8px" }}
          >
            {emoji}
          </MenuItem>
        ))}
      </Menu>
      <Snackbar open={!!actionError} autoHideDuration={4000} onClose={() => setActionError(null)} message={actionError} />
    </Dialog>
  );
};

export default GroupChatModal;
