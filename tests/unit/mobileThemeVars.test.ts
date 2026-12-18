import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";

// The app's extensionless relative imports need a ".ts" retry under plain node.
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (e) {
      if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return next(specifier + ".ts", context);
      throw e;
    }
  }
});
const { buildThemeVars } = await import("../../src/app/[sdSlug]/mobile/components/mobileThemeVars.ts");

type Config = Parameters<typeof buildThemeVars>[1];

const appTheme = {
  light: { primary: "#1765C1", secondary: "#E91E63", background: "#FFFFFF", surface: "#FFFFFF", textColor: "#222222" },
  dark: { primary: "#90CAF9", secondary: "#FFB74D", background: "#121212", surface: "#1E1E1E", textColor: "#EEEEEE" }
};

// ChurchAppsSupport#1827: the Secondary saved on B1Admin's App Theme page was ignored.
describe("mobile theme secondary color", () => {
  it("uses the saved Secondary in light and dark mode", () => {
    const config = { appTheme } as unknown as Config;
    assert.equal(buildThemeVars("light", config)["--mb-secondary"], "#E91E63");
    assert.equal(buildThemeVars("dark", config)["--mb-secondary"], "#FFB74D");
  });

  it("falls back to the primary color when no Secondary is saved", () => {
    const config = { appTheme: { light: { primary: "#2E7D32" } } } as unknown as Config;
    const light = buildThemeVars("light", config);
    assert.equal(light["--mb-secondary"], light["--mb-primary"]);
    const none = buildThemeVars("dark", undefined);
    assert.equal(none["--mb-secondary"], none["--mb-primary"]);
  });
});
