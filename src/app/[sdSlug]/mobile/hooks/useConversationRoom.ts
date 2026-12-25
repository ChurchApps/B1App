"use client";

import { useEffect, useEffectEvent, useId } from "react";
import { SocketHelper, SubscriptionManager, UserHelper } from "@churchapps/apphelper";

interface Reaction {
  messageId?: string;
  personId?: string;
  emoji: string;
  added?: boolean;
}

export function useConversationRoom(
  conversationId: string | null | undefined,
  personId: string | undefined,
  onMessage: () => void,
  onReaction?: (messageId: string, emoji: string, added: boolean) => void
) {
  const handlerId = useId();
  const churchId = UserHelper.currentUserChurch?.church?.id;
  const reactions = !!onReaction;
  const refresh = useEffectEvent(onMessage);
  const react = useEffectEvent((data: Reaction | null) => {
    if (data?.messageId && data.personId !== personId) onReaction?.(data.messageId, data.emoji, !!data.added);
  });

  useEffect(() => {
    if (!conversationId) return;
    if (churchId) SubscriptionManager.joinRoom(conversationId, churchId, personId).catch(() => undefined);
    SocketHelper.addHandler("message", handlerId + "-msg", () => refresh());
    SocketHelper.addHandler("deleteMessage", handlerId + "-del", () => refresh());
    if (reactions) SocketHelper.addHandler("reaction", handlerId + "-reaction", data => react(data));

    return () => {
      SocketHelper.removeHandler(handlerId + "-msg");
      SocketHelper.removeHandler(handlerId + "-del");
      if (reactions) SocketHelper.removeHandler(handlerId + "-reaction");
      if (churchId) SubscriptionManager.leaveRoom(conversationId, churchId).catch(() => undefined);
    };
  }, [churchId, conversationId, personId, handlerId, reactions]);
}
