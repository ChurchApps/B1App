import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChordProHelper } from "../../src/helpers/ChordProHelper.ts";

describe("ChordProHelper.transposeChords", () => {
  it("transposes every chord exactly once", () => {
    assert.equal(ChordProHelper.transposeChords("[C] [D]", 2), "[D] [E]");
    assert.equal(ChordProHelper.transposeChords("[G]Amazing [C]grace [G/B]how [D]sweet", 2), "[A]Amazing [D]grace [A/C#]how [E]sweet");
  });

  it("leaves lines without chords unchanged", () => {
    assert.equal(ChordProHelper.transposeChords("no chords here", 3), "no chords here");
  });
});

describe("ChordProHelper.formatLyrics", () => {
  it("renders a section marker as a heading", () => {
    assert.equal(ChordProHelper.formatLyrics("[Chorus]", 0), "<h3 style=\"margin-bottom:0px\">Chorus</h3>");
  });

  it("keeps a lyric line that starts and ends with a chord as a line (issue 1449)", () => {
    const html = ChordProHelper.formatLyrics("[D]Waking or [G]sleeping, Thy [D]presence my [A]light.[D]", 0);
    assert.ok(!html.includes("<h3"), html);
    assert.ok(html.startsWith("<div class=\"line\">"), html);
  });
});

// Issue #1822: the member app spelled every chord with sharps and skipped 6/9 chords.
describe("ChordProHelper flat spelling (issue 1822)", () => {
  it("leaves a flat chart exactly as written when the key is not changed", () => {
    assert.equal(ChordProHelper.formatLyrics("[F]Holy [Bb]is the [Eb]Lord", 0), "<div class=\"line\"><sup>F</sup>Holy <sup>Bb</sup>is the <sup>Eb</sup>Lord</div>");
  });

  it("spells with flats when the target key is a flat key", () => {
    assert.equal(ChordProHelper.transposeChords("[C] [G] [F]", 3, true), "[Eb] [Bb] [Ab]");
    assert.equal(ChordProHelper.transposeChords("[C] [G] [F]", 3, false), "[D#] [A#] [G#]");
  });

  it("names the key buttons the way musicians do", () => {
    assert.deepEqual(ChordProHelper.keyNames, [
      "C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"
    ]);
    assert.equal(ChordProHelper.usesFlats(3), true);
    assert.equal(ChordProHelper.usesFlats(7), false);
    assert.equal(ChordProHelper.usesFlatsFor("Bm", 0), true);
  });
});

describe("ChordProHelper chords with a slash in the name (issue 1822)", () => {
  it("transposes a 6/9 chord with the rest of the line", () => {
    assert.equal(ChordProHelper.transposeChords("[Eb6/9]Holy [Ab]is", 1, false), "[E6/9]Holy [A]is");
  });

  it("transposes the bass note of a 6/9 slash chord", () => {
    assert.equal(ChordProHelper.transposeChords("[C6/9/E] hello", 2, false), "[D6/9/F#] hello");
  });
});
