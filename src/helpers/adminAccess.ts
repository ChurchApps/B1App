import { Permissions, UserHelper } from "@churchapps/helpers";

const { membershipApi: m, attendanceApi: a, givingApi: g, contentApi: c, doingApi: d, messagingApi: t } = Permissions;

// Any of these opens a staff area of B1Admin. Permissions churches commonly give every member
// (View Members, View Names, self check-in, chat host) are left out so members don't get the link.
export const ADMIN_PERMISSIONS = [
  c.content.edit,
  c.streamingServices.edit,
  m.people.view,
  m.people.edit,
  m.groups.edit,
  m.groupMembers.edit,
  m.plans.edit,
  m.forms.admin,
  m.forms.edit,
  m.roles.view,
  m.roles.edit,
  m.settings.edit,
  a.attendance.view,
  a.attendance.viewSummary,
  a.attendance.edit,
  a.services.edit,
  g.donations.viewSummary,
  g.donations.view,
  g.donations.edit,
  g.donations.enter,
  g.settings.view,
  g.settings.edit,
  d.tasks.view,
  d.tasks.edit,
  d.tasks.admin,
  t.texting.send
];

export const canAccessAdmin = (): boolean => !!UserHelper.currentUserChurch && ADMIN_PERMISSIONS.some((p) => UserHelper.checkAccess(p));
