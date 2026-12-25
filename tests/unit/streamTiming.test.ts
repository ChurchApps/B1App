import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { streamAt, updateServiceTimes } from "../../src/helpers/StreamingServiceHelper.ts";
import { getStreamVideoUrl } from "../../src/helpers/sermonEmbed.ts";
import type { StreamingServiceExtendedInterface } from "../../src/helpers/interfaces.ts";

function service(overrides: Partial<StreamingServiceExtendedInterface> = {}) {
  const entry: StreamingServiceExtendedInterface = {
    id: "morning",
    label: "",
    videoUrl: "",
    provider: "",
    providerKey: "",
    serviceTime: "2026-01-04T15:00:00Z",
    earlyStart: "5:00",
    chatBefore: "10:00",
    chatAfter: "2:00",
    sermon: { duration: 3600 },
    ...overrides
  };
  updateServiceTimes({ services: [entry] });
  return entry;
}

const at = (time: string) => new Date(`2026-01-04T${time}Z`);

describe("stream schedule", () => {
  it("starts the video early without moving the countdown and includes both chat boundaries", () => {
    const live = service();
    assert.deepEqual(live.localCountdownTime, at("15:00:00"));
    assert.deepEqual(live.localStartTime, at("14:55:00"));
    assert.deepEqual(live.localEndTime, at("15:55:00"));
    assert.deepEqual(streamAt([live], at("14:44:59")), { currentService: live, chatOpen: false, phase: "countdown", showPlayer: true });
    assert.equal(streamAt([live], at("14:45:00")).chatOpen, true);
    assert.equal(streamAt([live], at("15:57:00")).chatOpen, true);
    assert.deepEqual(streamAt([live], at("15:57:01")), { currentService: null, chatOpen: false, phase: "offline", showPlayer: false });
  });

  it("keeps the service ending first until its chat closes, regardless of input order", () => {
    const first = service();
    const next = service({ id: "next", serviceTime: "2026-01-04T15:55:00Z" });
    assert.equal(streamAt([next, first], at("15:56:00")).currentService, first);
    assert.equal(streamAt([first, next], at("15:57:01")).currentService, next);
  });

  it("uses a 90 minute duration by default and accepts partial or blank offsets", () => {
    const live = service({ sermon: undefined, earlyStart: "", chatBefore: "1:15", chatAfter: "3" });
    assert.deepEqual(live.localChatStart, at("14:58:45"));
    assert.deepEqual(live.localEndTime, at("16:30:00"));
    assert.deepEqual(live.localChatEnd, at("16:33:00"));
  });

  it("shows the player one hour before the service and switches from countdown to video to ended", () => {
    const services = [service()];
    assert.equal(streamAt(services, at("13:59:59")).showPlayer, false);
    assert.equal(streamAt(services, at("14:00:00")).showPlayer, true);
    assert.equal(streamAt(services, at("14:55:00")).phase, "countdown");
    assert.equal(streamAt(services, at("14:55:01")).phase, "playing");
    assert.equal(streamAt(services, at("15:55:00")).phase, "playing");
    assert.equal(streamAt(services, at("15:55:01")).phase, "ended");
  });

  it("starts embedded videos at the viewer's arrival offset after a ten-second grace period", () => {
    const youtube = service({ sermon: { videoType: "youtube", videoData: "video" } });
    const vimeo = service({ sermon: { videoType: "vimeo", videoData: "1234" } });
    const early = at("14:55:10").getTime();
    const late = at("14:56:11").getTime();
    assert.match(getStreamVideoUrl(youtube, early), /&start=1$/);
    assert.match(getStreamVideoUrl(youtube, late), /&start=71$/);
    assert.equal(getStreamVideoUrl(vimeo, early), "https://player.vimeo.com/video/1234#t=0m0s");
    assert.equal(getStreamVideoUrl(vimeo, late), "https://player.vimeo.com/video/1234#t=71s");
    assert.equal(getStreamVideoUrl(service({ videoUrl: "/broadcast" }), late), "/broadcast");
  });

  it("ignores invalid dates and empty schedules", () => {
    const invalid = service({ serviceTime: "" });
    const live = service();
    assert.equal(streamAt([invalid, live], at("15:00:00")).currentService, live);
    assert.deepEqual(streamAt([], at("15:00:00")), { currentService: null, chatOpen: false, phase: "offline", showPlayer: false });
  });
});
