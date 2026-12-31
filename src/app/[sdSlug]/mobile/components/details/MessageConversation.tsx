"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, CircularProgress, IconButton, Popover, Snackbar, TextField, Typography } from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import PersonAddAlt1Icon from "@mui/icons-material/PersonAddAlt1";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EmojiEmotionsOutlinedIcon from "@mui/icons-material/EmojiEmotionsOutlined";
import { Emojis } from "@/components/video/chat";
import { ApiHelper, Locale, SocketHelper, UserHelper } from "@churchapps/apphelper";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ConversationInterface, MessageInterface, PersonInterface, PrivateMessageInterface } from "@churchapps/helpers";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import UserContext from "@/context/UserContext";
import { mobileTheme } from "../mobileTheme";
import { PersonAvatar, QuietEmpty, TextLink } from "../kit";
import { enterSends, formatMessageTime } from "../util";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { useFormattingShortcuts } from "../FormattingPopup";
import { ChatMessageContent } from "../MarkdownMessage";
import { useMessageActions } from "../useMessageActions";
import { ChatAttachButton } from "../ChatAttachButton";
import { useConversationRoom } from "../../hooks/useConversationRoom";
import { apiGetList } from "@/helpers/apiGetList";

interface Props {
  id: string;
  config: ConfigurationInterface;
}

interface PersonWithDM extends PersonInterface {
  allowDirectMessages?: boolean;
}

export const MessageConversation = ({ id, config: _config }: Props) => {
  const tc = mobileTheme.colors;
  const router = useRouter();
  const searchParams = useSearchParams();
  const userContext = React.useContext(UserContext);

  const conversationIdParam = searchParams?.get("conversationId") || null;
  const [conversationId, setConversationId] = React.useState<string | null>(conversationIdParam);
  const [pending, setPending] = React.useState<MessageInterface[]>([]);
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [snack, setSnack] = React.useState<string | null>(null);
  const [emojiAnchor, setEmojiAnchor] = React.useState<HTMLElement | null>(null);
  const keyboardViewport = useKeyboardViewport();
  const keyboardHeight = keyboardViewport?.height;

  const listRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const { onKeyDown: onFormatKeyDown, popup: formattingPopup } = useFormattingShortcuts(inputRef, text, setText);

  const myPersonId = userContext?.person?.id || UserHelper.currentUserChurch?.person?.id || "";
  const myDisplayName = userContext?.person?.name?.display || UserHelper.currentUserChurch?.person?.name?.display || "";

  const { data: personData } = useQuery<PersonWithDM | null>({
    queryKey: ["community-person", id],
    queryFn: async () => {
      const person = await ApiHelper.get("/people/" + id, "MembershipApi").catch(() => null);
      if (person) return person;
      const people = await apiGetList<PersonWithDM>("/people/basic?ids=" + id, "MembershipApi").catch(() => []);
      return people[0] ?? null;
    },
    enabled: !!id
  });
  const person = personData ?? null;
  // Existing threads stay writable; the age gate only blocks opening a new conversation.
  const messagingBlocked = person?.allowDirectMessages === false && !conversationId;

  // Also the read receipt: the route clears notifyPersonId for this thread only.
  const { data: existingConvId } = useQuery<string | null>({
    queryKey: ["private-message-conv", myPersonId, id],
    queryFn: async () => {
      const match: PrivateMessageInterface = await ApiHelper.get(`/privateMessages/existing/${id}`, "MessagingApi");
      return match?.conversationId ?? null;
    },
    enabled: !!id && !!myPersonId,
    // The mobile provider caches for 60s and persists to IndexedDB; a stale hit would skip the receipt.
    staleTime: 0
  });

  const scrollToBottom = React.useCallback(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, []);

  React.useEffect(() => {
    if (keyboardHeight) scrollToBottom();
  }, [keyboardHeight, scrollToBottom]);

  React.useEffect(() => {
    if (existingConvId && !conversationId) setConversationId(existingConvId);
  }, [existingConvId, conversationId]);

  // Realtime split: always listen for alerts-room events; conditionally join conversation room once known.
  const queryClient = useQueryClient();

  const refreshThread = React.useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["private-message-conv", myPersonId, id] });
    if (conversationId) queryClient.invalidateQueries({ queryKey: ["mobile-message-conversation", conversationId] });
  }, [queryClient, myPersonId, id, conversationId]);

  React.useEffect(() => {
    const handlerId = "MessageConversation-alerts";
    SocketHelper.addHandler("privateMessage", handlerId + "-pm", refreshThread);
    SocketHelper.addHandler("privateRoomAdded", handlerId + "-room", refreshThread);
    return () => {
      SocketHelper.removeHandler(handlerId + "-pm");
      SocketHelper.removeHandler(handlerId + "-room");
    };
  }, [refreshThread]);

  useConversationRoom(conversationId, myPersonId, refreshThread);

  const {
    data: serverMessages,
    isError: messagesErrored,
    refetch: refetchMessages
  } = useQuery<MessageInterface[]>({
    queryKey: ["mobile-message-conversation", conversationId],
    queryFn: () => conversationId ? apiGetList<MessageInterface>("/messages/conversation/" + conversationId, "MessagingApi") : [],
    enabled: !!conversationId,

    refetchInterval: () =>
      typeof document !== "undefined" && document.visibilityState === "visible" ? 5000 : false,
    refetchIntervalInBackground: false
  });

  React.useEffect(() => {
    if (messagesErrored) setError(Locale.label("mobile.details.unableToLoadMessages"));
  }, [messagesErrored]);

  React.useEffect(() => {
    if (!serverMessages || pending.length === 0) return;
    setPending((prev) =>
      prev.filter((p) => !serverMessages.some((s) => s.content === p.content && s.personId === p.personId)));
  }, [serverMessages, pending.length]);

  const messages: MessageInterface[] | null = React.useMemo(() => {
    if (!conversationId) return myPersonId ? [] : null;
    if (serverMessages === undefined) return null;
    return [...serverMessages, ...pending];
  }, [conversationId, myPersonId, serverMessages, pending]);

  const { editingId, editMessage, cancelEdit, actionHandlers, actions } = useMessageActions({
    scope: "details",
    personId: myPersonId,
    setDraft: setText,
    refresh: refetchMessages,
    setError
  });

  React.useEffect(() => {
    if (messages?.length) requestAnimationFrame(scrollToBottom);
  }, [messages, scrollToBottom]);

  const createConversation = async () => {
    const convParams = [
      {
        allowAnonymousPosts: false,
        contentType: "privateMessage",
        contentId: myPersonId,
        title: Locale.label("mobile.details.privateMessageTitle").replace("{}", myDisplayName || Locale.label("mobile.details.private")),
        visibility: "hidden"
      }
    ];
    const convData: ConversationInterface[] = await ApiHelper.post("/conversations", convParams, "MessagingApi");
    const newConvId: string | undefined = convData?.[0]?.id;
    if (!newConvId) throw new Error(Locale.label("mobile.details.couldNotCreateConversation"));

    const pmData: PrivateMessageInterface[] = await ApiHelper.post(
      "/privateMessages",
      [{ fromPersonId: myPersonId, toPersonId: id, conversationId: newConvId }],
      "MessagingApi"
    );
    // The server returns the pair's existing row when there is one, so post into that thread instead.
    const convId: string = pmData?.[0]?.conversationId || newConvId;

    setConversationId(convId);
    return convId;
  };

  const showSendError = (e: unknown) => {
    const reason = (e as Error)?.message;
    if (reason === "ageRestricted") setError(Locale.label("mobile.details.messageBlockedAge"));
    else if (reason === "messagingDisabled") setError(Locale.label("mobile.details.messageBlockedDisabled"));
    else setError(Locale.label("mobile.details.messageFailed"));
  };

  const ensureConversation = async () => {
    try {
      return conversationId || await createConversation();
    } catch (e) {
      showSendError(e);
      return undefined;
    }
  };

  const sendAttachment = async (link: string, thread: string) => {
    // The typed text goes along unless it is a message being edited by now.
    const typed = editingId ? "" : text.trim();
    setSending(true);
    try {
      await ApiHelper.post("/messages", [{ conversationId: thread, content: typed ? `${typed}\n\n${link}` : link, displayName: myDisplayName }], "MessagingApi");
      if (typed) setText("");
      await refetchMessages();
    } catch (e) {
      showSendError(e);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async () => {
    const content = text.trim();
    if (!content || sending) return;
    if (!myPersonId) {
      setError(Locale.label("mobile.details.mustBeSignedIn"));
      return;
    }
    setSending(true);
    setError(null);

    if (editingId) {
      cancelEdit();
      try {
        await ApiHelper.post("/messages", [{ id: editingId, conversationId, content, displayName: myDisplayName }], "MessagingApi");
        await refetchMessages();
      } catch {
        setError(Locale.label("mobile.details.messageFailed"));
        editMessage({ id: editingId, content });
      } finally {
        setSending(false);
      }
      return;
    }

    const optimistic: MessageInterface = {
      id: "temp-" + Date.now(),
      conversationId: conversationId || "",
      content,
      displayName: myDisplayName,
      personId: myPersonId,
      timeSent: new Date()
    };
    setPending((prev) => [...prev, optimistic]);
    setText("");

    try {
      const thread = conversationId || await createConversation();
      await ApiHelper.post("/messages", [{ conversationId: thread, content, displayName: myDisplayName }], "MessagingApi");
      await refetchMessages();
    } catch (e) {
      showSendError(e);
      setPending((prev) => prev.filter((m) => m.id !== optimistic.id));
    } finally {
      setSending(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => prev + emoji);
    setEmojiAnchor(null);
    // Return focus to the composer so the user can keep typing.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const name = person?.name?.display || Locale.label("mobile.details.conversation");

  const renderBubble = (m: MessageInterface, index: number) => {
    const mine = m.personId === myPersonId;
    const isPersisted = !!m.id && !m.id.startsWith("temp-");
    const showActions = mine && isPersisted;

    return (
      <Box
        key={m.id || index}
        sx={{ display: "flex", width: "100%", minWidth: 0, alignItems: "center", justifyContent: mine ? "flex-end" : "flex-start", gap: "2px", mb: "8px" }}
      >
        {showActions && (
          <IconButton
            size="small"
            aria-label={Locale.label("mobile.details.messageActions")}
            {...actionHandlers(m)}
            sx={{ color: tc.textSecondary, p: "4px" }}
          >
            <MoreVertIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}
        <Box sx={{ maxWidth: "80%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" }}>
          <Box
            sx={{
              minWidth: 0,
              px: "14px",
              py: "10px",
              bgcolor: mine ? tc.chip : tc.surface,
              color: mine ? tc.onChip : tc.text,
              border: `1px solid ${mine ? "transparent" : tc.border}`,
              borderRadius: "14px",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              fontSize: 15,
              lineHeight: "21px",
              "& a": { color: "inherit", textDecoration: "underline", wordBreak: "break-all", overflowWrap: "anywhere" }
            }}
          >
            <ChatMessageContent text={m.content || ""} />
          </Box>
          <Typography data-testid="message-time" sx={{ fontSize: 12, color: tc.textSecondary, mt: "2px" }}>{formatMessageTime(m.timeSent)}</Typography>
        </Box>
      </Box>
    );
  };

  // On a phone it is pinned between the shell's app bar and tab bar. With the keyboard open it covers both and fills what
  // is left of the screen, because iOS pans the page instead of shrinking it.
  const phonePosition = keyboardViewport
    ? { top: `${keyboardViewport.top}px`, height: `${keyboardViewport.height}px`, pt: mobileTheme.safe.top }
    : { top: `calc(${mobileTheme.headerHeight}px + ${mobileTheme.safe.top})`, bottom: `calc(${mobileTheme.tabBarHeight}px + ${mobileTheme.safe.bottom})` };
  const desktopHeight = `calc(${keyboardHeight ? `${keyboardHeight}px` : "100dvh"} - 136px)`;

  return (
    <Box
      sx={(theme) => ({
        display: "flex",
        flexDirection: "column",
        width: "100%",
        maxWidth: "100%",
        overflow: "hidden",
        bgcolor: tc.background,
        [theme.breakpoints.down("md")]: { position: "fixed", left: 0, right: 0, boxSizing: "border-box", zIndex: keyboardViewport ? theme.zIndex.appBar + 1 : "auto", ...phonePosition },
        [theme.breakpoints.up("md")]: { height: desktopHeight, border: `1px solid ${tc.border}`, borderRadius: "10px" }
      })}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: "10px", px: "16px", py: "8px", bgcolor: tc.surface, borderBottom: `1px solid ${tc.border}` }}>
        <Box component={Link} href={`/mobile/community/${id}`} sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "10px", textDecoration: "none", color: "inherit" }}>
          <PersonAvatar person={person} name={name} size={32} />
          <Typography component="h1" noWrap sx={{ minWidth: 0, fontSize: 17, fontWeight: 650, color: tc.text }}>{name}</Typography>
        </Box>
        <IconButton
          aria-label={Locale.label("mobile.details.newConversation")}
          onClick={() => router.push("/mobile/messages/new")}
          sx={{ color: tc.textSecondary }}
        >
          <PersonAddAlt1Icon />
        </IconButton>
      </Box>

      <Box
        ref={listRef}
        data-chat-feed
        sx={{ flex: 1, minHeight: 0, minWidth: 0, overflowY: "auto", overflowX: "hidden", p: "16px", display: "flex", flexDirection: "column" }}
      >
        {messages === null && (
          <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", flex: 1 }}>
            <CircularProgress size={28} sx={{ color: tc.primary }} />
          </Box>
        )}
        {messages !== null && messages.length === 0 && (
          <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            <QuietEmpty>{Locale.label("mobile.details.startConversationWith").replace("{}", name)}</QuietEmpty>
          </Box>
        )}
        {messages !== null && messages.length > 0 && <Box sx={{ mt: "auto" }}>{messages.map(renderBubble)}</Box>}
      </Box>

      {editingId && (
        <Box sx={{ flexShrink: 0, bgcolor: tc.surface, borderTop: `1px solid ${tc.border}`, px: "16px", py: "8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
          <Typography sx={{ fontSize: 13.5, color: tc.textSecondary, fontWeight: 600 }}>{Locale.label("mobile.details.editingMessage")}</Typography>
          <TextLink onClick={cancelEdit}>{Locale.label("mobile.details.cancel")}</TextLink>
        </Box>
      )}

      {messagingBlocked && (
        <Box sx={{ flexShrink: 0, width: "100%", bgcolor: tc.surface, borderTop: `1px solid ${tc.border}`, px: "16px", py: "14px", textAlign: "center" }}>
          <QuietEmpty sx={{ fontSize: 14 }}>{Locale.label("mobile.details.messagingNotAvailable")}</QuietEmpty>
        </Box>
      )}
      {!messagingBlocked && (
        <Box sx={{ flexShrink: 0, width: "100%", minWidth: 0, bgcolor: tc.surface, borderTop: `1px solid ${tc.border}`, pl: "6px", pr: "8px", py: "8px", display: "flex", alignItems: "flex-end", gap: "6px" }}>
          <IconButton
            aria-label={Locale.label("mobile.details.openEmojiPicker")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => setEmojiAnchor(e.currentTarget)}
            sx={{ flexShrink: 0, color: tc.textSecondary, width: 44, height: 44 }}
          >
            <EmojiEmotionsOutlinedIcon sx={{ fontSize: 22 }} />
          </IconButton>
          <ChatAttachButton ensureConversation={ensureConversation} onAttached={sendAttachment} onError={setError} disabled={sending || !myPersonId} hidden={!!editingId} />
          {/* The format row sits under the box, not beside it. */}
          <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
            <TextField
              inputRef={inputRef}
              multiline
              maxRows={4}
              placeholder={Locale.label("mobile.details.typeMessage")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              slotProps={{ htmlInput: { enterKeyHint: "enter" } }}
              onKeyDown={(e) => {
                onFormatKeyDown(e);
                if (e.key === "Enter" && !e.shiftKey && enterSends()) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              sx={{
                "& .MuiOutlinedInput-root": { borderRadius: "6px", bgcolor: tc.surface, fontSize: 16, minHeight: 44, px: "12px", py: "10px" },
                "& .MuiOutlinedInput-notchedOutline": { borderColor: tc.control }
              }}
            />
            {formattingPopup}
          </Box>
          <IconButton
            aria-label={Locale.label("mobile.details.send")}
            // Keep focus in the box so the format row under it does not vanish and move Send mid-tap.
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleSend}
            disabled={sending || !text.trim()}
            sx={{
              flexShrink: 0,
              width: 44,
              height: 44,
              borderRadius: "6px",
              bgcolor: tc.primary,
              color: tc.onPrimary,
              "&:hover": { bgcolor: tc.primary },
              "&.Mui-disabled": { bgcolor: tc.border, color: tc.textSecondary }
            }}
          >
            {sending ? <CircularProgress size={18} sx={{ color: tc.onPrimary }} /> : <SendIcon sx={{ fontSize: 20 }} />}
          </IconButton>
        </Box>
      )}

      <Popover
        anchorEl={emojiAnchor}
        open={!!emojiAnchor}
        onClose={() => setEmojiAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "left" }}
        transformOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{
          paper: {
            sx: {
              width: 280,
              maxWidth: "90vw",
              maxHeight: 240,
              p: `${mobileTheme.spacing.sm}px`,
              "& a": {
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                lineHeight: 1,
                textDecoration: "none",
                cursor: "pointer"
              }
            }
          }
        }}
      >
        <Emojis selectedFunction={handleInsertEmoji} />
      </Popover>

      {actions}

      <Snackbar
        open={!!error}
        autoHideDuration={4000}
        onClose={() => setError(null)}
        message={error || ""}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
      <Snackbar
        open={!!snack}
        autoHideDuration={2500}
        onClose={() => setSnack(null)}
        message={snack || ""}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
};
