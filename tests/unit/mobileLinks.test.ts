import assert from "node:assert/strict";
import { it } from "node:test";
import type { LoginUserChurchInterface } from "@churchapps/helpers";
import { navigationLinks } from "../../src/app/[sdSlug]/mobile/helpers/navigationLinks.ts";

const links = [
  { id: "home", linkType: "page" },
  { id: "group", linkType: "folder" },
  { id: "divider", linkType: "separator" },
  { id: "empty", linkType: "folder" },
  { id: "gap", linkType: "separator", parentId: "empty" },
  { id: "team", linkType: "plans", parentId: "group", visibility: "team" },
  { id: "directory", linkType: "page", parentId: "group", visibility: "members" },
  { id: "website", linkType: "url", visibility: "everyone" }
].map(link => ({ ...link, linkData: "", icon: "", category: "b1Tab" }));

const memberWithTags = (tags: string): LoginUserChurchInterface => ({
  jwt: "member",
  person: { name: {}, contactInfo: {} },
  church: {},
  apis: [],
  groups: [{ id: "group", name: "Group", tags, leader: false }]
});

it("keeps top-level separators and hides folders without visible children from visitors", () => {
  const { topLevel, allLinks, folderChildren } = navigationLinks(links);
  assert.deepEqual(topLevel.map((l) => l.id), ["home", "divider", "website"]);
  assert.deepEqual(allLinks.map((l) => l.id), ["home", "group", "empty", "website"]);
  assert.deepEqual(folderChildren("group"), []);
  assert.deepEqual(folderChildren("empty"), []);
  assert.deepEqual(folderChildren(undefined), []);
  assert.deepEqual(navigationLinks(undefined).topLevel, []);
});

it("respects team tags and preserves the configured order within folders", () => {
  const member = navigationLinks(links, memberWithTags("teams"));
  assert.deepEqual(member.topLevel.map((l) => l.id), ["home", "group", "divider", "website"]);
  assert.deepEqual(member.folderChildren("group").map((l) => l.id), ["directory"]);
  const team = navigationLinks(links, memberWithTags("welcome,team"));
  assert.deepEqual(team.folderChildren("group").map((l) => l.id), ["team", "directory"]);
});
