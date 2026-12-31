// A chat attachment is an ordinary markdown link in the message text, "[flyer.pdf](https://{site}/mobile/attachment/{id})".
// The Api hands out the file itself only to people who can read the conversation.
const LINK = /\[([^\]]*)\]\([^\s)]*\/mobile\/attachment\/([A-Za-z0-9_-]{1,64})\)/g;

export interface ChatAttachmentRef { id: string; name: string }

export const MAX_ATTACHMENT_BYTES = 10485760;

const MIME_TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

// By extension, because that is what the Api checks and some phones leave file.type empty.
export const attachmentMimeType = (fileName: string): string | undefined => MIME_TYPES[fileName.split(".").pop()?.toLowerCase() || ""];

export const attachmentLink = (origin: string, id: string, fileName: string) => `[${fileName.replace(/[[\]()]/g, "")}](${origin}/mobile/attachment/${id})`;

export const splitAttachments = (content: string): { text: string; attachments: ChatAttachmentRef[] } => {
  const attachments = [...content.matchAll(LINK)].map(([, name, id]) => ({ id, name }));
  return { text: attachments.length ? content.replace(LINK, "").trim() : content, attachments };
};

// One-line previews and notifications show the file name instead of the link.
export const attachmentPreview = (content: string) => content.replace(LINK, "$1");
