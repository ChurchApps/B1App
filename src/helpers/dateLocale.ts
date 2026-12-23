import { DateHelper } from "@churchapps/helpers";
import { viewerDateLocale } from "./language";

let churchRegion: string | undefined;
// Only set in the browser, once labels in the viewer's language are in, so a page still hydrates with the dates it was sent with.
let viewerLanguage: string | undefined;

export const dateLocale = (region?: string) => viewerDateLocale(DateHelper.normalizeLocale(region), viewerLanguage);

export const setChurchRegion = (region?: string) => {
  churchRegion = region;
  DateHelper.setLocale(dateLocale(region));
};

export const setViewerLanguage = (navigatorLanguage: string) => {
  viewerLanguage = navigatorLanguage;
  setChurchRegion(churchRegion);
};
