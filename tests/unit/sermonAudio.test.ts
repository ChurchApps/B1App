import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sermonAudioUrl, sermonDownloadHref, sermonHasVideo } from "../../src/app/[sdSlug]/mobile/components/sermonAudio.ts";

// ChurchAppsSupport#1625: the mobile sermon screen plays and downloads a sermon's podcast audio.
describe("sermonAudioUrl", () => {
  it("accepts http(s) audio and rejects anything else", () => {
    assert.equal(sermonAudioUrl({ audioUrl: "https://cdn.example.com/ep1.mp3" } as any), "https://cdn.example.com/ep1.mp3");
    assert.equal(sermonAudioUrl({ audioUrl: "" } as any), null);
    assert.equal(sermonAudioUrl({ audioUrl: "javascript:alert(1)" } as any), null);
    assert.equal(sermonAudioUrl({} as any), null);
    assert.equal(sermonAudioUrl(null), null);
  });
});

describe("sermonHasVideo", () => {
  it("is true for a YouTube sermon and false for an audio-only one", () => {
    assert.equal(sermonHasVideo({ videoType: "youtube", videoData: "abc123" } as any), true);
    assert.equal(sermonHasVideo({ audioUrl: "https://cdn.example.com/ep1.mp3" } as any), false);
  });
});

describe("sermonDownloadHref", () => {
  // ChurchAppsSupport#1712: the Api's plain redirect to audio hosted elsewhere (anchor.fm) opened the file in a new
  // tab under the host's file name, so Download goes through the site's route, which saves it under the sermon title.
  it("links to the site's sermon download route", () => {
    assert.equal(sermonDownloadHref("CHU00000001", "SER00000001"), "/api/sermons/download/CHU00000001/SER00000001");
  });
});
