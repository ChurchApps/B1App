import type { ChatUserInterface } from "./interfaces";

export class ChatHelper {

  static getDisplayNameCookie(): string | undefined {
    const entry = document.cookie.split("; ").find((c) => c.startsWith("displayName="));
    if (!entry) return undefined;
    const value = entry.slice("displayName=".length);
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  static setDisplayNameCookie(name: string) {
    document.cookie = "displayName=" + encodeURIComponent(name) + "; path=/";
  }

  static getUser(): ChatUserInterface {
    let name = ChatHelper.getDisplayNameCookie();
    if (!name) {
      name = `Anonymous${1000 + Math.floor(Math.random() * 9000)}`;
      ChatHelper.setDisplayNameCookie(name);
    }
    return ChatHelper.userFromName(name);
  }

  static userFromName(name: string, isHost = false): ChatUserInterface {
    const [firstName, ...rest] = name.split(" ");
    return { firstName, lastName: rest.join(" "), isHost };
  }

  static displayName(user: ChatUserInterface) {
    return user.lastName ? `${user.firstName} ${user.lastName}` : user.firstName;
  }

  static insertLinks(text: string) {
    const escapeHtml = (str: string) => str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

    const exp = /(\b(https?|ftp|file):\/\/[-A-Z0-9+&@#/%?=~_|!:,.;]*[-A-Z0-9+&@#/%=~_|])/ig;
    const imageExp = /\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i;
    const escapedText = escapeHtml(text);
    return escapedText.replace(exp, (match) => {
      let safeUrl: string;
      try { safeUrl = encodeURI(decodeURI(match)); } catch { safeUrl = encodeURI(match); }
      if (imageExp.test(match)) return `<a href='${safeUrl}' target='_blank' rel='noopener noreferrer'><img src='${safeUrl}' alt='' style='max-width:100%;border-radius:8px;display:block;margin-top:4px;' /></a>`;
      return `<a href='${safeUrl}' target='_blank' rel='noopener noreferrer'>${match}</a>`;
    });
  }
}
