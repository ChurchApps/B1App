"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { GlobalStyles } from "@mui/material";
import { nlNL } from "@mui/material/locale";
import { ThemeProvider as MuiThemeProvider, createTheme } from "@mui/material/styles";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { labelLanguage } from "@/helpers/language";
import { buildThemeVars, isDark, type MobileThemeMode } from "./mobileThemeVars";

export type { MobileThemeMode };

// chip = the other variant was the only one uploaded, so it needs its own backdrop to stay visible.
export interface BrandLogo { src: string; chip?: string }

interface MobileThemeContextValue {
  mode: MobileThemeMode;
  toggle: () => void;
  setMode: (mode: MobileThemeMode) => void;
  logos: { bar?: BrandLogo; header?: BrandLogo };
}

const STORAGE_KEY = "b1mobile.theme";

const MobileThemeContext = createContext<MobileThemeContextValue>({
  mode: "light",
  toggle: () => {},
  setMode: () => {},
  logos: {}
});

export const useMobileThemeMode = () => useContext(MobileThemeContext);

const darkInputStyles = {
  "html[data-mobile-theme=\"dark\"] .MuiInputBase-input": { color: "var(--mb-text)" },
  "html[data-mobile-theme=\"dark\"] .MuiInputBase-input::placeholder": { color: "var(--mb-text-hint)", opacity: 1 },
  "html[data-mobile-theme=\"dark\"] .MuiFormLabel-root": { color: "var(--mb-text-secondary)" },
  "html[data-mobile-theme=\"dark\"] .MuiFormLabel-root.Mui-focused": { color: "var(--mb-primary)" },
  "html[data-mobile-theme=\"dark\"] .MuiOutlinedInput-notchedOutline": { borderColor: "var(--mb-border)" },
  "html[data-mobile-theme=\"dark\"] .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--mb-border-light)" },
  "html[data-mobile-theme=\"dark\"] .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--mb-primary)" },
  "html[data-mobile-theme=\"dark\"] .MuiFilledInput-root": { backgroundColor: "var(--mb-surface-variant)" },
  "html[data-mobile-theme=\"dark\"] .MuiInput-underline:before": { borderBottomColor: "var(--mb-border)" },
  "html[data-mobile-theme=\"dark\"] .MuiSelect-icon": { color: "var(--mb-text-secondary)" },
  "html[data-mobile-theme=\"dark\"] .MuiFormHelperText-root": { color: "var(--mb-text-secondary)" }
};

export const MobileThemeProvider: React.FC<{ children: React.ReactNode; config?: ConfigurationInterface }> = ({ children, config }) => {
  const [mode, setModeState] = useState<MobileThemeMode>("light");

  useEffect(() => {
    if (typeof window === "undefined") return;
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(STORAGE_KEY); } catch { }
    if (stored === "light" || stored === "dark") {
      setModeState(stored);
      return;
    }
    // Follow OS preference until user toggles (which writes to localStorage).
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setModeState(mq.matches ? "dark" : "light");
    const handler = (e: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(STORAGE_KEY)) return;
      } catch { }
      setModeState(e.matches ? "dark" : "light");
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-mobile-theme", mode);
    return () => { document.documentElement.removeAttribute("data-mobile-theme"); };
  }, [mode]);

  const setMode = useCallback((next: MobileThemeMode) => {
    setModeState(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { }
  }, []);

  const toggle = useCallback(() => {
    setModeState(prev => {
      const next: MobileThemeMode = prev === "light" ? "dark" : "light";
      try { window.localStorage.setItem(STORAGE_KEY, next); } catch { }
      return next;
    });
  }, []);

  const vars = useMemo(() => buildThemeVars(mode, config), [mode, config]);
  // logoLight is drawn for light backgrounds, logoDark for dark.
  const logos = useMemo(() => {
    const a = config?.appearance as { logoLight?: string; logoDark?: string } | undefined;
    const light = a?.logoLight ? { src: a.logoLight, chip: "#FFFFFF" } : undefined;
    const dark = a?.logoDark ? { src: a.logoDark, chip: "#141b24" } : undefined;
    const pick = (bg: string): BrandLogo | undefined => {
      const [match, other] = isDark(bg) ? [dark, light] : [light, dark];
      return match ? { src: match.src } : other;
    };
    return { bar: pick(vars["--mb-background"]), header: pick(vars["--mb-header"]) };
  }, [config, vars]);
  const value = useMemo<MobileThemeContextValue>(() => ({ mode, toggle, setMode, logos }), [mode, toggle, setMode, logos]);
  const muiTheme = useMemo(() => createTheme({
    palette: {
      mode,
      primary: { main: vars["--mb-primary"], contrastText: vars["--mb-on-primary"] },
      secondary: { main: vars["--mb-secondary"] },
      background: { default: vars["--mb-background"], paper: vars["--mb-surface"] },
      text: { primary: vars["--mb-text"], secondary: vars["--mb-text-secondary"] }
    },
    shape: { borderRadius: 6 },
    typography: { fontFamily: "inherit", button: { fontWeight: 600, textTransform: "none" } },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 6, minHeight: 40, paddingLeft: 16, paddingRight: 16, boxShadow: "none" },
          outlined: { borderColor: vars["--mb-control"], color: vars["--mb-text"], "&:hover": { borderColor: vars["--mb-control"], backgroundColor: vars["--mb-background"] } },
          sizeLarge: { minHeight: 48, fontSize: 15 }
        }
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 10 } } },
      MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: { border: `1px solid ${vars["--mb-border"]}`, borderRadius: 10 } } }
    }
  }, ...(labelLanguage(navigator.language) === "nl" ? [nlNL] : [])), [mode, vars]);

  const mobileThemeGlobalStyles = (
    <GlobalStyles
      styles={{
        ":root": {
          ...vars,
          "--safe-top": "env(safe-area-inset-top, 0px)",
          "--safe-bottom": "env(safe-area-inset-bottom, 0px)",
          "--safe-left": "env(safe-area-inset-left, 0px)",
          "--safe-right": "env(safe-area-inset-right, 0px)"
        },
        'html[data-mobile-theme="dark"]': { colorScheme: "dark" },
        'html[data-mobile-theme="light"]': { colorScheme: "light" },

        "body": { margin: 0, backgroundColor: vars["--mb-background"], color: vars["--mb-text"] },
        "@media (prefers-reduced-motion: reduce)": { "*, *::before, *::after": { transitionDuration: "0.01ms !important", animationDuration: "0.01ms !important" } },
        ...darkInputStyles
      }}
    />
  );

  return (
    <MobileThemeContext.Provider value={value}>
      <MuiThemeProvider theme={muiTheme}>
        {mobileThemeGlobalStyles}
        {children}
      </MuiThemeProvider>
    </MobileThemeContext.Provider>
  );
};
