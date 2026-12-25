import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getSermonEmbed, sermonAudioUrl, sermonDownloadHref, sermonHasVideo } from "../../src/helpers/sermonEmbed.ts";

// ChurchAppsSupport#1625: the mobile sermon screen plays and downloads a sermon's podcast audio.
describe("sermonAudioUrl", () => {
  it("accepts http(s) audio and rejects anything else", () => {
    assert.equal(sermonAudioUrl({ audioUrl: "https://cdn.example.com/ep1.mp3" }), "https://cdn.example.com/ep1.mp3");
    assert.equal(sermonAudioUrl({ audioUrl: "" }), null);
    assert.equal(sermonAudioUrl({ audioUrl: "javascript:alert(1)" }), null);
    assert.equal(sermonAudioUrl({}), null);
    assert.equal(sermonAudioUrl(null), null);
  });
});

describe("sermonHasVideo", () => {
  it("is true for a YouTube sermon and false for an audio-only one", () => {
    assert.equal(sermonHasVideo({ videoType: "youtube", videoData: "abc123" }), true);
    assert.equal(sermonHasVideo({ audioUrl: "https://cdn.example.com/ep1.mp3" }), false);
  });
});

describe("sermonDownloadHref", () => {
  // ChurchAppsSupport#1712: the Api's plain redirect to audio hosted elsewhere (anchor.fm) opened the file in a new
  // tab under the host's file name, so Download goes through the site's route, which saves it under the sermon title.
  it("links to the site's sermon download route", () => {
    assert.equal(sermonDownloadHref("CHU00000001", "SER00000001"), "/api/sermons/download/CHU00000001/SER00000001");
  });
});

describe("getSermonEmbed", () => {
  it("keeps autoplay on mobile and uses a clean YouTube link for listings", () => {
    const sermon = { videoType: "youtube", videoData: "abc123" };
    const base = "https://www.youtube.com/embed/abc123";
    assert.equal(getSermonEmbed(sermon, "listing").embedUrl, base);
    assert.equal(getSermonEmbed(sermon).embedUrl, base + "?rel=0&modestbranding=1");
    assert.deepEqual(getSermonEmbed(sermon, "mobile"), {
      embedUrl: base + "?autoplay=1&rel=0&modestbranding=1",
      contentUrl: "https://www.youtube.com/watch?v=abc123"
    });
  });

  it("uses the provider's public page for external playback", () => {
    const providers = [
      ["youtube_channel", "https://www.youtube.com/channel/123/live"],
      ["vimeo", "https://vimeo.com/123"],
      ["facebook", "https://www.facebook.com/video.php?v=123"]
    ];
    for (const [videoType, contentUrl] of providers) {
      const sermon = { videoType, videoData: "123" };
      const mobile = getSermonEmbed(sermon, "mobile");
      assert.equal(mobile.contentUrl, contentUrl);
      assert.match(mobile.embedUrl!, /[?&]autoplay=1/);
      assert.doesNotMatch(getSermonEmbed(sermon).embedUrl!, /autoplay/);
    }
  });

  it("accepts only HTTP links for custom mobile videos", () => {
    const videoUrl = "https://example.com/video";
    assert.deepEqual(getSermonEmbed({ videoUrl }, "mobile"), { embedUrl: videoUrl, contentUrl: videoUrl });
    assert.deepEqual(getSermonEmbed({ videoType: "other", videoData: "javascript:void(0)", videoUrl }, "mobile"), {});
    assert.deepEqual(getSermonEmbed({ videoUrl: "data:text/html,test" }, "mobile"), {});
    assert.deepEqual(getSermonEmbed(null, "mobile"), {});
  });
});
