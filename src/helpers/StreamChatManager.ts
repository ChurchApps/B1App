import { ChatHelper } from "./ChatHelper";
import type { ChatUserInterface } from "./interfaces";
import { ApiHelper, ConversationStore, PresenceStore, SocketHelper, SubscriptionManager, UserHelper } from "@churchapps/apphelper";
import { Permissions } from "@churchapps/helpers";
import type { ConversationInterface } from "@churchapps/helpers";

export class StreamChatManager {

  // Boot the unified delivery primitives directly. NotificationService.initialize
  // requires authenticated person/church context, which anonymous viewers lack.
  static async initStream(): Promise<void> {
    await SocketHelper.init();
    ConversationStore.ensureHandlers();
    PresenceStore.ensureHandlers();
    SubscriptionManager.setupRejoin();
  }

  static async loadRoom(churchId: string, serviceId: string, room: "chat" | "hostchat"): Promise<ConversationInterface | null> {
    if (room === "chat") {
      const conversation: ConversationInterface = await ApiHelper.getAnonymous(`/conversations/current/${churchId}/streamingLive/${serviceId}`, "MessagingApi");
      return { ...conversation, churchId, title: "Chat" };
    }
    if (!UserHelper.checkAccess(Permissions.contentApi.chat.host)) return null;
    const details = await ApiHelper.get(`/streamingServices/${serviceId}/hostChat`, "ContentApi");
    if (!details?.room) return null;
    const conversation: ConversationInterface = await ApiHelper.get(`/conversations/current/${churchId}/streamingLiveHost/${encodeURIComponent(details.room)}`, "MessagingApi");
    return { ...conversation, churchId, title: "Host Chat" };
  }

  static async joinRoom(conversation: ConversationInterface, user: ChatUserInterface): Promise<void> {
    if (!conversation?.id || !conversation.churchId) return;
    const displayName = ChatHelper.displayName(user);
    await Promise.all([
      SubscriptionManager.joinRoom(conversation.id, conversation.churchId, undefined, displayName),
      ConversationStore.loadByConversationId(conversation.id, conversation.churchId)
    ]);
  }

  static async leaveRoom(conversation: ConversationInterface): Promise<void> {
    if (!conversation?.id || !conversation.churchId) return;
    await SubscriptionManager.leaveRoom(conversation.id, conversation.churchId);
    ConversationStore.forget(conversation.id);
    PresenceStore.forget(conversation.id);
  }

  static setConnectionName(displayName: string) {
    if (SocketHelper.socketId) {
      ApiHelper.postAnonymous("/connections/setName", { socketId: SocketHelper.socketId, name: displayName }, "MessagingApi");
    }
  }

  static getUser(): ChatUserInterface {
    const user = ChatHelper.getUser();
    if (ApiHelper.isAuthenticated && UserHelper.user) {
      const { firstName, lastName } = UserHelper.user;
      user.firstName = firstName || user.firstName;
      user.lastName = lastName || "";
      user.isHost = UserHelper.checkAccess(Permissions.contentApi.chat.host);
    }
    return user;
  }
}
