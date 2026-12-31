import { Locale, UserHelper } from "@churchapps/apphelper";
import type { PersonInterface } from "@churchapps/helpers";
import { apiGetList } from "@/helpers/apiGetList";
import { personPhoto } from "../components/util";
import { attachmentPreview } from "./chatAttachments";

export interface NotificationItem {
  id?: string;
  churchId?: string;
  title?: string;
  message?: string;
  timeSent?: string | Date;
  isNew?: boolean;
  link?: string;
  contentType?: string;
  contentId?: string;
  triggeredByPersonId?: string;
}

export interface Conversation {
  id: string;
  pmId?: string;
  personId: string;
  conversationId?: string;
  personName: string;
  personPhoto?: string;
  preview: string;
  lastTime?: string;
  unread: boolean;
}

interface PrivateMessageListRow {
  id?: string;
  pmId?: string;
  privateMessageId?: string;
  privateMessage?: { id?: string };
  fromPersonId?: string;
  toPersonId?: string;
  notifyPersonId?: string;
  conversationId?: string;
  lastMessageTime?: string;
  conversation?: { id?: string; dateCreated?: string; messages?: { content?: string }[] };
}

const fetchMessages = () => apiGetList<PrivateMessageListRow>("/privateMessages", "MessagingApi");

const loadParticipants = async (messages: PrivateMessageListRow[], myPersonId?: string) => {
  const ids = new Set<string>();
  const rows = messages.map((pm) => {
    const otherId = myPersonId && pm.fromPersonId === myPersonId ? pm.toPersonId : pm.fromPersonId;
    if (otherId) ids.add(otherId);
    return { pm, otherId };
  });
  const people = ids.size ? await apiGetList<PersonInterface>(`/people/basic?ids=${[...ids].join(",")}`, "MembershipApi") : [];
  return { rows, people };
};

export const fetchRecentContacts = async () => {
  const { people } = await loadParticipants(await fetchMessages(), UserHelper.person?.id);
  return people;
};

const fetchConversations = async (myPersonId?: string): Promise<Conversation[]> => {
  const { rows, people } = await loadParticipants(await fetchMessages(), myPersonId);
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const conversations = new Map<string, Conversation>();
  for (const { pm, otherId } of rows) {
    const pmId = pm.pmId || pm.privateMessageId || pm.privateMessage?.id || pm.id;
    const conversationId = pm.conversationId || pm.conversation?.id || (pm.pmId ? pm.id : undefined);
    const id = conversationId || pmId;
    if (!id || !otherId || conversations.has(id)) continue;
    const person = peopleById.get(otherId);
    conversations.set(id, {
      id,
      pmId,
      personId: otherId,
      conversationId,
      personName: person?.name?.display || Locale.label("mobile.components.unknown"),
      personPhoto: personPhoto(person),
      preview: attachmentPreview(pm.conversation?.messages?.[0]?.content || "").replace(/<[^>]+>/g, ""),
      lastTime: pm.lastMessageTime || pm.conversation?.dateCreated,
      unread: !!myPersonId && pm.notifyPersonId === myPersonId
    });
  }
  return [...conversations.values()];
};

export const conversationQuery = (personId?: string) => ({
  queryKey: ["conversations", personId] as const,
  queryFn: () => fetchConversations(personId)
});

export const notificationsQuery = (userId?: string) => ({
  queryKey: ["notifications", userId] as const,
  queryFn: () => apiGetList<NotificationItem>("/notifications/my", "MessagingApi")
});

export const conversationHref = (c: Conversation) => {
  const path = `/mobile/messages/${c.personId}`;
  return c.conversationId ? `${path}?conversationId=${encodeURIComponent(c.conversationId)}` : path;
};
