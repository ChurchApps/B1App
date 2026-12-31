import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AssignmentInterface, PlanInterface, PositionInterface } from "@churchapps/helpers";
import { apiGetList } from "@/helpers/apiGetList";
import { forPersonKey, forPersonQuery } from "../helpers/actFor";
import { assignedPlans } from "@/helpers/serviceOrder";

interface CacheTimes {
  assignments: number;
  details: number;
}

export const useServingSchedule = (enabled: boolean, userId?: string, cache?: CacheTimes, forPersonId?: string) => {
  const assignmentsKey = forPersonKey(["/assignments/my", "DoingApi", userId], forPersonId);
  const assignments = useQuery({
    queryKey: assignmentsKey,
    queryFn: () => apiGetList<AssignmentInterface>("/assignments/my" + forPersonQuery(forPersonId), "DoingApi"),
    enabled,
    staleTime: 5 * 60 * 1000,
    ...(cache && { gcTime: cache.assignments })
  });

  const positionIds = useMemo(() => [...new Set(assignments.data?.map((a) => a.positionId))].sort(), [assignments.data]);
  const positionIdsKey = positionIds.join(",");
  const positions = useQuery({
    queryKey: ["/positions/ids", "DoingApi", positionIdsKey],
    queryFn: () => apiGetList<PositionInterface>("/positions/ids?ids=" + positionIdsKey, "DoingApi"),
    enabled: enabled && positionIds.length > 0,
    staleTime: 10 * 60 * 1000,
    ...(cache && { gcTime: cache.details })
  });

  const planIds = useMemo(() => [...new Set(positions.data?.map((p) => p.planId))].sort(), [positions.data]);
  const planIdsKey = planIds.join(",");
  const plans = useQuery({
    queryKey: ["/plans/ids", "DoingApi", planIdsKey],
    queryFn: () => apiGetList<PlanInterface>("/plans/ids?ids=" + planIdsKey, "DoingApi"),
    enabled: enabled && planIds.length > 0,
    staleTime: 10 * 60 * 1000,
    ...(cache && { gcTime: cache.details })
  });

  const schedule = useMemo(() => assignedPlans(assignments.data, positions.data, plans.data), [assignments.data, positions.data, plans.data]);
  const queries = [assignments, positions, plans];
  const isLoading = enabled && queries.some((q) => q.isLoading);
  const failed = queries.filter((q) => q.isLoadingError);
  const loadFailed = enabled && !isLoading && failed.length > 0;
  const retryLoad = () => failed.forEach((q) => { void q.refetch(); });

  return { assignmentsKey, schedule, planIds, assignmentsLoading: assignments.isLoading, isLoading, loadFailed, retryLoad };
};
