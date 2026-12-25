"use client";

import { useContext, useEffect, useEffectEvent, useState } from "react";
import { Locale } from "@churchapps/apphelper";
import type { ConversationInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { ChatHelper } from "@/helpers/ChatHelper";
import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import type { ChatStateInterface, ChatUserInterface, StreamConfigInterface } from "@/helpers/interfaces";
import { StreamChatManager } from "@/helpers/StreamChatManager";
import { streamAt, updateServiceTimes } from "@/helpers/StreamingServiceHelper";

function useStreamRoom(churchId: string | undefined, serviceId: string | undefined, room: "chat" | "hostchat", user: ChatUserInterface) {
  const [conversation, setConversation] = useState<ConversationInterface | null>(null);
  const joinRoom = useEffectEvent((next: ConversationInterface) => StreamChatManager.joinRoom(next, user));

  useEffect(() => {
    setConversation(null);
    if (!churchId || !serviceId) return;
    let active = true;
    let joined: ConversationInterface | null = null;

    const join = async () => {
      const next = await StreamChatManager.loadRoom(churchId, serviceId, room);
      if (!active || !next) return;
      joined = next;
      await joinRoom(next);
      if (active) setConversation(next);
    };

    join().catch(error => console.error("Failed to join stream chat:", error));
    return () => {
      active = false;
      if (joined) void StreamChatManager.leaveRoom(joined);
    };
  }, [churchId, serviceId, room]);

  return conversation;
}

function useStreamTime(services: StreamConfigInterface["services"]) {
  const [timing, setTiming] = useState(() => streamAt([], new Date(0)));

  useEffect(() => {
    const update = () => {
      const next = streamAt(services || [], new Date());
      setTiming(previous => {
        const unchanged = previous.currentService === next.currentService && previous.chatOpen === next.chatOpen
          && previous.phase === next.phase && previous.showPlayer === next.showPlayer;
        return unchanged ? previous : next;
      });
    };
    update();
    if (!services?.length) return;
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [services]);

  return timing;
}

export function useLiveStream(keyName: string | undefined, includeInteraction: boolean) {
  const context = useContext(UserContext);
  const [config, setConfig] = useState<StreamConfigInterface>();
  const [user, setUser] = useState<ChatUserInterface>({ firstName: "", lastName: "", isHost: false });
  const [chatReady, setChatReady] = useState(false);

  useEffect(() => {
    setConfig(undefined);
    setChatReady(false);
    if (!keyName) return;
    const controller = new AbortController();
    const { signal } = controller;

    const load = async () => {
      const response = await fetch(`${EnvironmentHelper.Common.ContentApi}/preview/data/${keyName}`, { signal });
      if (!response.ok) throw new Error("Stream config request failed: " + response.status);
      const result: StreamConfigInterface = await response.json();
      if (signal.aborted) return;
      updateServiceTimes(result);
      setConfig({ ...result, keyName });
      if (includeInteraction) {
        await StreamChatManager.initStream();
        if (!signal.aborted) setChatReady(true);
      }
    };

    load().catch(error => {
      if (!signal.aborted) console.error("Failed to load stream config:", error);
    });
    return () => controller.abort();
  }, [keyName, includeInteraction]);

  const syncUser = useEffectEvent(() => {
    const next = StreamChatManager.getUser();
    const name = ChatHelper.displayName(next);
    if (user.firstName && name !== ChatHelper.displayName(user)) StreamChatManager.setConnectionName(name);
    setUser(next);
  });

  useEffect(() => {
    if (includeInteraction) syncUser();
  }, [includeInteraction, context?.user, context?.userChurch]);

  const updateName = (name: string) => {
    StreamChatManager.setConnectionName(name);
    ChatHelper.setDisplayNameCookie(name);
    setUser(ChatHelper.userFromName(name, user.isHost));
  };

  const timing = useStreamTime(config?.services);
  const { currentService, chatOpen } = timing;
  const serviceId = chatReady ? currentService?.id : undefined;
  const mainConversation = useStreamRoom(config?.churchId, serviceId, "chat", user);
  const hostConversation = useStreamRoom(config?.churchId, user.isHost ? serviceId : undefined, "hostchat", user);
  const chatState: ChatStateInterface = { mainConversation, hostConversation, user, updateName, chatOpen, chatStart: currentService?.localChatStart };
  const streamConfig = hostConversation && config?.tabs && !config.tabs.some(tab => tab.type === "hostchat")
    ? { ...config, tabs: [...config.tabs, { type: "hostchat", text: Locale.label("video.chat.hostChat"), icon: "group", data: "", url: "" }] }
    : config;
  return { streamConfig, timing, chatState };
}
