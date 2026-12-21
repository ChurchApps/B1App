"use client";

import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { accent as deriveAccent, isValidHex, shade, tint } from "@/helpers/colorTints";
import { sanitizeCustomCss } from "@/helpers/customContentSecurity";
import React from "react";

interface Props { config: ConfigurationInterface }

const RADIUS_DEFAULTS = { sm: "4px", md: "8px", lg: "12px", xl: "16px" };
const SHADOW_DEFAULTS = {
  sm: "0 1px 2px rgba(0,0,0,0.05)",
  md: "0 2px 4px rgba(0,0,0,0.1)",
  lg: "0 4px 8px rgba(0,0,0,0.15)"
};

// Shape of globalStyles.palette / globalStyles.fonts once parsed; every key is optional.
interface ThemePalette {
  light?: string;
  lightAccent?: string;
  accent?: string;
  darkAccent?: string;
  dark?: string;
  primary?: string;
  secondary?: string;
  success?: string;
  warning?: string;
  error?: string;
  primaryLight?: string;
  primaryDark?: string;
  radius?: Partial<typeof RADIUS_DEFAULTS>;
  shadow?: Partial<typeof SHADOW_DEFAULTS>;
  typeScale?: number | string;
}

interface ThemeFonts {
  heading?: string;
  body?: string;
}

const pushKV = (lines: string[], key: string, value: string | undefined) => {
  if (value !== undefined && value !== null && value !== "") lines.push(`${key}: ${value};`);
};

// <Theme> mounts again on every client-side navigation. Snippets that set globals
// (RefTagger's `var refTagger = { settings }`) would wipe the library they loaded the
// first time, so each custom JS string only runs once per document.
const executedCustomJS = new Set<string>();

export const Theme: React.FC<Props> = (props) => {

  const googleFonts: string[] = [];
  const lines: string[] = [];

  let paletteExtras: ThemePalette = {};
  if (props.config.globalStyles?.palette) {
    let palette: ThemePalette = {};
    try { palette = JSON.parse(props.config.globalStyles.palette) || {}; } catch { /* malformed JSON */ }
    pushKV(lines, "--light", palette.light);
    pushKV(lines, "--lightAccent", palette.lightAccent);
    pushKV(lines, "--accent", palette.accent);
    pushKV(lines, "--darkAccent", palette.darkAccent);
    pushKV(lines, "--dark", palette.dark);
    // Semantic colors, defaulted the same way as the editor's theme (sections can use var(--primary)).
    pushKV(lines, "--primary", palette.primary || palette.accent || "#1976D2");
    pushKV(lines, "--secondary", palette.secondary || palette.darkAccent || "#424242");
    pushKV(lines, "--success", palette.success || "#4CAF50");
    pushKV(lines, "--warning", palette.warning || "#FF9800");
    pushKV(lines, "--error", palette.error || "#F44336");
    paletteExtras = palette;
  }

  if (props.config.globalStyles?.fonts) {
    let fonts: ThemeFonts = {};
    try { fonts = JSON.parse(props.config.globalStyles.fonts) || {}; } catch { /* malformed JSON */ }
    if (fonts.heading) pushKV(lines, "--headingFont", `'${fonts.heading}'`);
    if (fonts.body) pushKV(lines, "--bodyFont", `'${fonts.body}'`);
    if (fonts.heading && fonts.heading !== "Roboto") googleFonts.push(fonts.heading);
    if (fonts.body && fonts.body !== "Roboto" && fonts.body !== fonts.heading) googleFonts.push(fonts.body);
  }

  if (props.config.appTheme?.light) {
    const at = props.config.appTheme.light;
    pushKV(lines, "--app-primary", at.primary);
    pushKV(lines, "--app-primary-contrast", at.primaryContrast);
    pushKV(lines, "--app-secondary", at.secondary);
    pushKV(lines, "--app-background", at.background);
    pushKV(lines, "--app-surface", at.surface);
    pushKV(lines, "--app-text", at.textColor);

    if (isValidHex(at.primary)) {
      pushKV(lines, "--app-primary-light", paletteExtras.primaryLight || tint(at.primary, 0.85));
      pushKV(lines, "--app-primary-dark", paletteExtras.primaryDark || shade(at.primary, 0.2));
      pushKV(lines, "--app-accent", paletteExtras.accent || at.secondary || deriveAccent(at.primary));
    }
  }

  const radius = { ...RADIUS_DEFAULTS, ...(paletteExtras.radius || {}) };
  pushKV(lines, "--app-radius-sm", radius.sm);
  pushKV(lines, "--app-radius-md", radius.md);
  pushKV(lines, "--app-radius-lg", radius.lg);
  pushKV(lines, "--app-radius-xl", radius.xl);

  const shadow = { ...SHADOW_DEFAULTS, ...(paletteExtras.shadow || {}) };
  pushKV(lines, "--app-shadow-sm", shadow.sm);
  pushKV(lines, "--app-shadow-md", shadow.md);
  pushKV(lines, "--app-shadow-lg", shadow.lg);

  pushKV(lines, "--app-type-scale", String(paletteExtras.typeScale || 1));

  // Scoped nav rules avoid clobbering auto-derived link color cascade.
  const navRules: string[] = [];
  if (props.config.globalStyles?.navStyles) {
    try {
      const navStyles = JSON.parse(props.config.globalStyles.navStyles);
      const solid = navStyles?.solid;
      if (solid) {
        pushKV(lines, "--nav-bg-color", solid.backgroundColor);
        pushKV(lines, "--nav-link-color", solid.linkColor);
        pushKV(lines, "--nav-link-hover-color", solid.linkHoverColor);
        pushKV(lines, "--nav-active-color", solid.activeColor);
        // Site templates append Custom CSS that forces the menu colors with !important (ChurchAppsSupport#1850);
        // a color the church saved here must outrank it, hence the repeated #navbar and !important.
        const solidNav = "#navbar#navbar#navbar:not(.transparent)";
        if (solid.backgroundColor) navRules.push(`${solidNav} { background: ${solid.backgroundColor} !important; }`);
        if (solid.linkColor) {
          navRules.push(`${solidNav} :is(a:not(#loginButton), #nav-menu, #headerLogo) { color: ${solid.linkColor} !important; }`);
          // The login chip keeps its own white-on-primary hover from Header.tsx.
          navRules.push(`${solidNav} :not(:hover) > #loginButton, ${solidNav} :not(:hover) > #loginButton #loginIcon { color: ${solid.linkColor} !important; }`);
        }
        if (solid.linkHoverColor) navRules.push(`${solidNav} a:not(#loginButton):hover { color: ${solid.linkHoverColor} !important; }`);
        if (solid.activeColor) navRules.push(`#navbar:not(.transparent) .active { border-bottom-color: ${solid.activeColor}; }`);
      }
      const transparent = navStyles?.transparent;
      if (transparent) {
        if (transparent.linkColor) navRules.push(`#navbar.transparent a, #navbar.transparent .nav-link { color: ${transparent.linkColor}; }`);
        if (transparent.linkHoverColor) navRules.push(`#navbar.transparent a:hover, #navbar.transparent .nav-link:hover { color: ${transparent.linkHoverColor}; }`);
        if (transparent.activeColor) navRules.push(`#navbar.transparent .active { border-bottom-color: ${transparent.activeColor}; }`);
      }
    } catch { /* malformed JSON */ }
  }

  const cssImports: string[] = [];
  const customCss = sanitizeCustomCss(props.config.globalStyles?.customCss || "").replace(/@import[^;]*;?/gi, (stmt) => { cssImports.push(stmt); return ""; });
  if (customCss.trim()) lines.push(customCss);

  const css = cssImports.map(i => i.endsWith(";") ? i : i + ";").join(" ") + ":root { " + lines.join("\n") + " } " + navRules.join("\n");

  // Rendered as a hoisted <link> below so fonts ship in the initial HTML (no FOUT/CLS).
  let googleFontsUrl = "";
  if (googleFonts.length > 0) {
    const fontList: string[] = [];
    googleFonts.forEach(f => fontList.push(f.replace(/ /g, "+") + ":wght@400;700"));
    googleFontsUrl = "https://fonts.googleapis.com/css2?family=" + fontList.join("&family=") + "&display=swap";
  }

  const customJsRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const root = customJsRef.current;
    if (!root) return;
    root.replaceChildren();
    const customJS = props?.config?.globalStyles?.customJS;
    if (!customJS) return;
    const template = document.createElement("template");
    template.innerHTML = customJS;
    root.append(template.content);
    const alreadyRan = executedCustomJS.has(customJS);
    executedCustomJS.add(customJS);
    // innerHTML-inserted scripts never execute; recreate them so they do.
    // CSP script-src 'strict-dynamic' trusts these non-parser-inserted nodes.
    root.querySelectorAll("script").forEach((old) => {
      if (alreadyRan) { old.remove(); return; }
      const script = document.createElement("script");
      Array.from(old.attributes).forEach((attr) => script.setAttribute(attr.name, attr.value));
      script.text = old.text;
      old.replaceWith(script);
    });
    // RefTagger only scans the page it loaded on; tag the new page's verses.
    if (alreadyRan) (window as Window & { refTagger?: { tag?: () => void } }).refTagger?.tag?.();
  }, [props?.config?.globalStyles?.customJS]);

  return (<>
    {/* Plain style tag: styled-jsx only compiles literal children, so `<style jsx>{css}` rendered empty. */}
    <style type="text/css">{css}</style>
    {googleFontsUrl && <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={googleFontsUrl} precedence="default" />
    </>}
    <div ref={customJsRef} />
  </>);
};
