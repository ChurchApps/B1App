import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MetaHelper } from "../../src/helpers/MetaHelper.ts";
import type { AppearanceInterface } from "@churchapps/apphelper";

const small = "https://content.churchapps.org/c1/settings/favicon_16x16.png";
const large = "https://content.churchapps.org/c1/settings/favicon_400x400.png";

describe("MetaHelper favicon", () => {
  it("uses the 400x400 favicon for the tab when the 16x16 copy is missing", () => {
    const meta = MetaHelper.getMetaData("Grace", undefined, undefined, { favicon_400x400: large } as AppearanceInterface);
    assert.deepEqual(meta.icons, { icon: large, shortcut: large, apple: large });
  });

  it("keeps the 16x16 for the tab and the 400x400 for apple when both exist", () => {
    const meta = MetaHelper.getMetaData("Grace", undefined, undefined, { favicon_16x16: small, favicon_400x400: large } as AppearanceInterface);
    assert.deepEqual(meta.icons, { icon: small, shortcut: small, apple: large });
  });

  it("sets no icons when no favicon is saved", () => {
    const meta = MetaHelper.getMetaData("Grace", undefined, undefined, {} as AppearanceInterface);
    assert.equal(meta.icons, undefined);
  });
});
