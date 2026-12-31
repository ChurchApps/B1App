import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachmentLink, attachmentMimeType, attachmentPreview, splitAttachments } from "../../src/app/[sdSlug]/mobile/helpers/chatAttachments.ts";

describe("chat attachments", () => {
  const link = attachmentLink("https://grace.b1.church", "f-1_x", "camp [2027] (v2).pdf");

  it("writes a plain markdown link and reads it back out of the message", () => {
    assert.equal(link, "[camp 2027 v2.pdf](https://grace.b1.church/mobile/attachment/f-1_x)");
    assert.deepEqual(splitAttachments(`See you there\n\n${link}`), { text: "See you there", attachments: [{ id: "f-1_x", name: "camp 2027 v2.pdf" }] });
  });

  it("leaves other links and text alone", () => {
    const text = "[site](https://example.com) and https://example.com/a.png ";
    assert.deepEqual(splitAttachments(text), { text, attachments: [] });
    assert.equal(attachmentPreview(text), text);
  });

  it("previews an attachment as its file name", () => {
    assert.equal(attachmentPreview(`Hi ${link}`), "Hi camp 2027 v2.pdf");
  });

  it("knows the three allowed types by extension", () => {
    assert.equal(attachmentMimeType("a.JPEG"), "image/jpeg");
    assert.equal(attachmentMimeType("a.b.pdf"), "application/pdf");
    assert.equal(attachmentMimeType("a.docx"), undefined);
    assert.equal(attachmentMimeType("noextension"), undefined);
  });
});
