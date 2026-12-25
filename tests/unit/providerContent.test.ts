import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { instructionContent, previewMediaType, providerMediaType } from "../../src/app/[sdSlug]/mobile/components/plans/providerContent.ts";

describe("provider previews", () => {
  it("keeps sections navigable and inherits the file's type and thumbnail", () => {
    const file = { downloadUrl: "/asset", thumbnail: "/poster.jpg", mediaType: "video" as const };
    const action = { id: "cached", relatedId: "stable", children: [{}, file] };
    const section = instructionContent({ itemType: "section", downloadUrl: "/other.mp4", children: [action] });
    assert.equal(section.url, undefined);
    const child = section.children?.[0];
    assert.equal(child?.id, "stable");
    assert.equal(child?.mediaType, "video");
    assert.equal(child?.downloadUrl, file.downloadUrl);
    assert.equal(child?.thumbnailUrl, file.thumbnail);
  });

  it("prefers an explicit media type and the action's own file", () => {
    const children = [{}, { downloadUrl: "/movie.OGG" }, { downloadUrl: "/poster.jpg" }];
    assert.equal(instructionContent({ children }).mediaType, "video");
    const audio = instructionContent({ mediaType: "audio", downloadUrl: "/asset", children });
    assert.equal(audio.url, "/asset");
    assert.equal(audio.mediaType, "audio");
    assert.equal(instructionContent({ content: "Introduction" }).mediaType, "text");
  });

  it("preserves file and embed precedence when a link contains both", () => {
    assert.equal(providerMediaType("/track.MP3?download"), "audio");
    assert.equal(providerMediaType("/embed/slides.png"), "image");
    assert.equal(previewMediaType("/embed/slides.png"), "iframe");
    assert.equal(providerMediaType("/embed/lesson"), "iframe");
    assert.equal(providerMediaType("/asset"), "image");
  });
});
