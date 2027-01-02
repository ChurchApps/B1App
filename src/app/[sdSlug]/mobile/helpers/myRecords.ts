import { forPersonKey, forPersonQuery } from "./actFor";
import { ApiHelper, DateHelper, Locale } from "@churchapps/apphelper";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { AnswerInterface, DonationInterface, GroupInterface, PersonInterface, QuestionInterface, RegistrationInterface, TaskInterface } from "@churchapps/helpers";
import type { EventRow } from "../components/group/GroupCalendarTab";
import { apiGetList } from "@/helpers/apiGetList";

export const useMyProfile = (personId?: string, enabled = true) => {
  const { data: serverPerson, isLoading: personLoading } = useQuery<PersonInterface>({
    queryKey: ["person", personId],
    queryFn: () => ApiHelper.get("/people/" + personId, "MembershipApi"),
    enabled: enabled && !!personId
  });

  const householdId = serverPerson?.householdId;
  const { data: household = [], isLoading: householdLoading, isError: householdIsError } = useQuery<PersonInterface[]>({
    queryKey: ["household", householdId],
    queryFn: () => apiGetList(`/people/household/${householdId}`, "MembershipApi"),
    enabled: enabled && !!householdId
  });

  return { serverPerson, personLoading, householdId, household, householdLoading, householdIsError };
};

export const useMyDonations = (personId: string | undefined, enabled: boolean) => useQuery<DonationInterface[]>({
  queryKey: ["donations", personId],
  queryFn: () => apiGetList("/donations/my", "GivingApi"),
  enabled
});

// Also returns gifts that have not settled yet (status "pending"). Only for a page that keeps them out of its totals.
export const useMyDonationsWithPending = (personId: string | undefined, enabled: boolean) => useQuery<DonationInterface[]>({
  queryKey: ["donations", personId, "includePending"],
  queryFn: () => apiGetList("/donations/my?includePending=1", "GivingApi"),
  enabled
});

export const useMyTimeline = (enabled: boolean) => useQuery<EventRow[]>({
  queryKey: ["/events/timeline"],
  queryFn: () => apiGetList("/events/timeline", "ContentApi"),
  enabled,
  staleTime: 60 * 1000
});

export interface MyFormSubmission {
  id?: string;
  formId?: string;
  submissionDate?: string | Date;
  form?: { id?: string; name?: string };
  questions?: QuestionInterface[];
  answers?: AnswerInterface[];
}

export interface MyAttendanceRecord {
  visitDate?: string | Date;
  groupId?: string;
  service?: { id?: string; name?: string };
  serviceTime?: { id?: string; name?: string };
}

// Read-only, self-scoped: the Api returns only what the signed-in member submitted or attended.
export const useMyFormSubmissions = (enabled: boolean) => useQuery<MyFormSubmission[]>({
  queryKey: ["/formsubmissions/my"],
  queryFn: () => apiGetList("/formsubmissions/my?include=questions,answers", "MembershipApi"),
  enabled,
  staleTime: 60 * 1000
});

// Same key on Me, Home and the group event cards, so they share one cache entry.
export const useMyRegistrations = (personId: string | undefined, enabled: boolean) => useQuery<RegistrationInterface[]>({
  queryKey: ["/registrations/person", personId],
  queryFn: () => apiGetList("/registrations/person/" + personId, "ContentApi"),
  enabled: enabled && !!personId,
  staleTime: 60 * 1000
});

export const useMyAttendance = (enabled: boolean) => useQuery<MyAttendanceRecord[]>({
  queryKey: ["/attendancerecords/my"],
  queryFn: () => apiGetList("/attendancerecords/my", "AttendanceApi"),
  enabled,
  staleTime: 5 * 60 * 1000
});

// Same key and fetcher as MePage / GroupsPage so the cache is shared.
export const useMyGroups = (enabled: boolean, userId?: string) => useQuery<GroupInterface[]>({
  queryKey: ["my-groups", userId],
  queryFn: () => apiGetList("/groups/my", "MembershipApi"),
  enabled,
  staleTime: 5 * 60 * 1000,
  gcTime: 15 * 60 * 1000
});

// The Api returns tasks oldest first and cards soonest due first; members see what just arrived on top.
const newestFirst = (a: TaskInterface, b: TaskInterface) => (new Date(b.dateCreated || 0).getTime() - new Date(a.dateCreated || 0).getTime()) || ((b.taskNumber || 0) - (a.taskNumber || 0));

// Open workflow cards assigned to the signed-in member, newest first.
export const useMyCards = (enabled: boolean, personId?: string) => useQuery<TaskInterface[]>({
  queryKey: forPersonKey(["/tasks/cards/my", "DoingApi"], personId),
  queryFn: async () => (await apiGetList<TaskInterface>("/tasks/cards/my" + forPersonQuery(personId), "DoingApi")).sort(newestFirst),
  enabled,
  staleTime: 60 * 1000
});

/** Open plain tasks assigned to a child, for their parent. */
export const useChildTasks = (childId: string) => useQuery<TaskInterface[]>({
  queryKey: forPersonKey(["/tasks", "DoingApi"], childId),
  queryFn: async () => (await apiGetList<TaskInterface>("/tasks" + forPersonQuery(childId), "DoingApi")).filter((t) => t.assignedToType === "person" && t.assignedToId === childId).sort(newestFirst),
  staleTime: 60 * 1000
});

// Open plain tasks assigned to the member or to one of their groups (the Api only returns the member's own groups);
// ones they only created are left to Me's Requests section.
const isMine = (t: TaskInterface, personId: string | undefined) => (t.assignedToType === "person" && t.assignedToId === personId) || t.assignedToType === "group";

export const useMyTasks = (personId: string | undefined, enabled: boolean) => useQuery<TaskInterface[]>({
  queryKey: ["/tasks", "DoingApi", personId],
  queryFn: async () => {
    const tasks = await apiGetList<TaskInterface>("/tasks", "DoingApi");
    return tasks.filter((t) => isMine(t, personId)).sort(newestFirst);
  },
  enabled: enabled && !!personId,
  staleTime: 60 * 1000
});

export const invalidateMyTasks = (queryClient: QueryClient) => Promise.all([
  queryClient.invalidateQueries({ queryKey: ["/tasks/cards/my", "DoingApi"] }),
  queryClient.invalidateQueries({ queryKey: ["/tasks", "DoingApi"] })
]);

// Group check-ins show the group's name; otherwise (or for a group the member has since left) the service.
export const attendanceTitle = (record: MyAttendanceRecord, groups: GroupInterface[]) => {
  const group = record.groupId ? groups.find((g) => g.id === record.groupId) : undefined;
  return group?.name || record.service?.name || record.serviceTime?.name || Locale.label("mobile.me.attended");
};

export const attendanceSubtitle = (record: MyAttendanceRecord, groups: GroupInterface[]) => {
  const date = record.visitDate ? DateHelper.prettyDate(new Date(record.visitDate)) : "";
  const title = attendanceTitle(record, groups);
  const detail = [record.service?.name, record.serviceTime?.name].find((n) => n && n !== title);
  return [date, detail].filter(Boolean).join(" · ");
};
