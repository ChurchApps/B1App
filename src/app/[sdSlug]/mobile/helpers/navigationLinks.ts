import type { LinkInterface, LoginUserChurchInterface } from "@churchapps/helpers";

type VisibleLink = LinkInterface & { visibility?: string };

export function navigationLinks(links: LinkInterface[] | null | undefined, userChurch?: LoginUserChurchInterface | null) {
  const teamMember = userChurch?.groups?.some((group) => group?.tags?.split(",").includes("team"));
  const visible = (Array.isArray(links) ? links : []).filter((link: VisibleLink) => {
    if (!userChurch?.jwt) return !link.visibility || link.visibility === "everyone";
    return link.visibility !== "team" || teamMember;
  });

  const allLinks = visible.filter((link) => link.linkType !== "separator");
  const folders = new Map<string, LinkInterface[]>();
  for (const link of allLinks) {
    if (!link.parentId) continue;
    const children = folders.get(link.parentId);
    if (children) children.push(link);
    else folders.set(link.parentId, [link]);
  }

  const folderChildren = (id?: string) => id ? folders.get(id) ?? [] : [];
  const topLevel = visible.filter((link) => !link.parentId && (link.linkType !== "folder" || folderChildren(link.id).length > 0));
  return { allLinks, topLevel, folderChildren };
}
