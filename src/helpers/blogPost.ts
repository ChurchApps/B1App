import { DateHelper } from "@churchapps/helpers";
import type { PostInterface } from "@/helpers/interfaces";

export const formatPostDate = (value: string | undefined, region?: string) => {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString(DateHelper.normalizeLocale(region), { year: "numeric", month: "long", day: "numeric" });
};

export const postExcerpt = (post: PostInterface) => post.excerpt || (post.content || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`~]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);

export const isRestrictedPost = (post: PostInterface) => post.visibility === "members" || post.visibility === "staff";
