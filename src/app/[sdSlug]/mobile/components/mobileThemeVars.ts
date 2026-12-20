import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { isValidHex as isValidHexColor, mix } from "../../../../helpers/colorTints";

export type MobileThemeMode = "light" | "dark";

const DEFAULT_PRIMARY = "#1765C1";

const isValidColor = isValidHexColor;

const pickColor = (...values: Array<string | null | undefined>) =>
  values.find((value) => isValidColor(value));

const getChurchColors = (mode: MobileThemeMode, config?: ConfigurationInterface) => {
  const appTheme = config?.appTheme?.[mode];
  if (!appTheme) return null;

  const hasUsableTheme = [appTheme.primary, appTheme.secondary, appTheme.background, appTheme.surface, appTheme.textColor]
    .some((value) => isValidColor(value));

  if (!hasUsableTheme) return null;
  return appTheme;
};

const lum = (hex: string) => {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// A church text color picked for its white surface can vanish on a dark custom background (ICOM: #3c3c3c on #1c1c5e).
export const isDark = (bg: string) => lum(bg) <= 0.18;
const readableOn = (fg: string, bg: string, light = "#FFFFFF", dark = "#141b24") => {
  const base = lum(bg) + 0.05;
  const readable = (color: string) => {
    const value = lum(color) + 0.05;
    return Math.max(value / base, base / value) >= 4.5;
  };
  if (readable(fg)) return fg;
  const fallback = isDark(bg) ? light : dark;
  if (readable(fallback)) return fallback;
  return readable("#FFFFFF") ? "#FFFFFF" : "#000000";
};

// Soft Blue (B1Admin default theme) with the church primary standing in for B1 blue: every surface,
// hairline, chip and the desktop header are mixed from that one color; status colors stay fixed.
export const buildThemeVars = (mode: MobileThemeMode, config?: ConfigurationInterface) => {
  const dark = mode === "dark";
  const churchColors = getChurchColors(mode, config);
  const lightChurchColors = dark ? getChurchColors("light", config) : null;
  const appearance = config?.appearance as { primaryColor?: string; primaryContrast?: string } | undefined;
  const brand = pickColor(lightChurchColors?.primary, dark ? undefined : churchColors?.primary, appearance?.primaryColor, DEFAULT_PRIMARY) || DEFAULT_PRIMARY;
  const W = "#FFFFFF", K = "#000000";

  const primary = pickColor(churchColors?.primary, dark ? mix(brand, W, 0.4) : brand) as string;
  const onPrimary = readableOn(pickColor(churchColors?.primaryContrast, dark ? undefined : appearance?.primaryContrast) || W, primary);
  const background = pickColor(churchColors?.background, dark ? mix(brand, "#0b0f15", 0.9) : mix(brand, W, 0.955)) as string;
  const surface = pickColor(churchColors?.surface, dark ? mix(brand, "#141a22", 0.88) : W) as string;
  const text = pickColor(churchColors?.textColor, dark ? "#E6EBF1" : mix(brand, "#141b24", 0.9)) as string;
  const muted = dark ? "#A7B1BD" : mix(brand, "#566170", 0.88);
  const darkSurface = isDark(surface);
  const surfaceMuted = readableOn(muted, surface, "#C9D0DC", "#4B5563");
  const selected = dark ? mix(brand, "#141a22", 0.6) : mix(brand, W, 0.85);
  const border = darkSurface !== dark ? mix(surface, darkSurface ? W : K, 0.22) : dark ? mix(brand, "#2a323d", 0.85) : mix(brand, "#dfe4ea", 0.9);
  const control = dark ? mix(brand, "#6d7785", 0.85) : mix(brand, "#7b8592", 0.88);
  const chip = dark ? mix(brand, "#141a22", 0.65) : mix(brand, W, 0.87);
  const deep = mix(brand, K, dark ? 0.45 : 0.4);
  const status = dark
    ? { ok: "#80D0A0", okBg: "#16301F", warn: "#F2C063", warnBg: "#3A2C0E", bad: "#F2939B", badBg: "#3D1A1E", neu: "#B4C2D2", neuBg: "#243142" }
    : { ok: "#236A43", okBg: "#E8F4EC", warn: "#805000", warnBg: "#FFF3D6", bad: "#AC2834", badBg: "#FDEDEF", neu: "#465A71", neuBg: "#EDF1F6" };

  return {
    "--mb-primary": primary,
    "--mb-primary-light": chip,
    "--mb-primary-deep": deep,
    "--mb-secondary": pickColor(churchColors?.secondary, primary) as string,
    "--mb-accent": primary,
    "--mb-background": background,
    "--mb-surface": surface,
    "--mb-surface-variant": background,
    "--mb-text": readableOn(text, surface),
    "--mb-on-background": readableOn(text, background),
    "--mb-on-background-muted": readableOn(muted, background, "#C9D0DC", "#4B5563"),
    "--mb-link-on-background": readableOn(dark ? mix(brand, W, 0.5) : mix(brand, K, 0.08), background, mix(brand, W, 0.7)),
    "--mb-text-secondary": surfaceMuted,
    "--mb-text-muted": surfaceMuted,
    "--mb-text-hint": readableOn(control, surface, surfaceMuted, surfaceMuted),
    "--mb-on-primary": onPrimary,
    "--mb-success": status.ok,
    "--mb-success-bg": status.okBg,
    "--mb-warning": status.warn,
    "--mb-warning-bg": status.warnBg,
    "--mb-error": status.bad,
    "--mb-error-bg": status.badBg,
    "--mb-neutral": status.neu,
    "--mb-neutral-bg": status.neuBg,
    "--mb-border": border,
    "--mb-border-light": border,
    "--mb-divider": border,
    "--mb-control": control,
    "--mb-link": readableOn(dark ? mix(brand, W, 0.5) : mix(brand, K, 0.08), surface),
    "--mb-eyebrow": readableOn(dark ? mix(brand, W, 0.5) : mix(brand, K, 0.05), surface),
    "--mb-selected": selected,
    "--mb-on-selected": readableOn(dark ? mix(brand, W, 0.8) : mix(brand, K, 0.45), selected),
    "--mb-chip": chip,
    "--mb-on-chip": readableOn(dark ? mix(brand, W, 0.78) : mix(brand, K, 0.45), chip),
    "--mb-icon-background": chip,
    "--mb-header": mix(brand, K, dark ? 0.72 : 0.58),
    "--mb-disabled": control,
    // Legacy art tokens resolve flat so any leftover wash/verse background reads as a plain deep panel.
    "--mb-wash-1": deep,
    "--mb-wash-2": deep,
    "--mb-wash-3": deep,
    "--mb-verse-1": deep,
    "--mb-verse-2": deep,
    "--mb-font-sans": "inherit",
    "--mb-radius-sm": "6px",
    "--mb-radius-md": "10px",
    "--mb-radius-lg": "10px",
    "--mb-radius-xl": "16px",
    "--mb-shadow-sm": "none",
    "--mb-shadow-md": "none",
    "--mb-shadow-lg": "0 12px 40px rgba(8,12,20,0.22)"
  };
};
