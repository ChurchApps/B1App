import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiHelper, Permissions as P, UserHelper, type LoginUserChurchInterface } from "@churchapps/helpers";
import { canAccessAdmin } from "../../src/helpers/adminAccess.ts";

const grant = (...permissions: { api: string; contentType: string; action: string }[]) => {
  UserHelper.currentUserChurch = { church: { id: "CHU1" } } as LoginUserChurchInterface;
  ApiHelper.apiConfigs = [...new Set(permissions.map((p) => p.api))].map((keyName) => ({ keyName, url: "", jwt: "", permissions: permissions.filter((p) => p.api === keyName) }));
};

describe("canAccessAdmin", () => {
  it("covers staff who don't edit the website", () => {
    for (const p of [P.contentApi.content.edit, P.membershipApi.people.edit, P.givingApi.donations.enter, P.attendanceApi.attendance.edit, P.doingApi.tasks.view]) {
      grant(p);
      assert.equal(canAccessAdmin(), true, `${p.contentType} ${p.action}`);
    }
  });

  it("leaves out members, including permissions churches give everyone", () => {
    grant(P.membershipApi.people.viewMembers, P.membershipApi.people.viewNames, P.attendanceApi.attendance.checkin, P.contentApi.chat.host);
    assert.equal(canAccessAdmin(), false);
    grant();
    assert.equal(canAccessAdmin(), false);
  });
});
