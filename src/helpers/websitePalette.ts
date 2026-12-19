import { isValidHex } from "./colorTints";

// The website's Primary color from globalStyles.palette, resolved the way Theme.tsx resolves --primary
// (primary, else accent). Undefined when the church saved none, so MUI keeps its default blue.
export const websitePrimaryColor = (paletteJson?: string): string | undefined => {
  if (!paletteJson) return undefined;
  try {
    const palette = JSON.parse(paletteJson) || {};
    const color = (palette.primary || palette.accent || "").trim();
    return isValidHex(color) ? color : undefined;
  } catch {
    return undefined;
  }
};
