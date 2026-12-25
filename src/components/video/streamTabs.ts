import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import type { StreamingTabInterface } from "@/helpers/interfaces";

export const TAB_SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";

export function streamTabUrl(tab: StreamingTabInterface, mobile = false) {
  let url = tab.url || "";
  if (url.startsWith("/stream")) return mobile || tab.type === "page" ? url : "";
  if (tab.type === "page" && !url.startsWith("http")) url = EnvironmentHelper.Common.ContentRoot + "/" + url;
  return /^https?:\/\//i.test(url) ? url : "";
}
