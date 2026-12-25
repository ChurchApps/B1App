import type { AssignmentInterface, PlanInterface, PlanItemInterface, PlanItemTimeInterface, PositionInterface, TimeInterface } from "@churchapps/helpers";

export function assignedPlans(assignments: AssignmentInterface[] = [], positions: PositionInterface[] = [], plans: PlanInterface[] = []) {
  const positionsById = new Map(positions.map((position) => [position.id, position]));
  const plansById = new Map(plans.map((plan) => [plan.id, plan]));
  return assignments.flatMap((assignment) => {
    const position = positionsById.get(assignment.positionId);
    const plan = position && plansById.get(position.planId);
    return position && plan?.serviceDate ? [{ assignment, position, plan, serviceDate: plan.serviceDate }] : [];
  });
}

export const includesTeam = (time: TimeInterface, team?: string) =>
  !!team && (time.teamList ?? time.teams?.split(",") ?? []).some((name) => name.trim() === team);

export function serviceOptions(times: TimeInterface[], teams: string[], selectedId?: string) {
  const services = times.filter((t) => t.id && (t.serviceTimeType ?? "service") === "service")
    .sort((a, b) => new Date(a.startTime ?? 0).getTime() - new Date(b.startTime ?? 0).getTime());
  const selected = services.find((t) => t.id === selectedId)
    ?? services.find((t) => teams.some((team) => includesTeam(t, team)))
    ?? services[0];
  return { services, selected };
}

// Build a new tree so switching services never mutates the cached order.
export function serviceOrder(items: PlanItemInterface[], rules: PlanItemTimeInterface[], timeId?: string) {
  const overrides = new Map(rules.filter((r) => timeId && r.timeId === timeId && r.planItemId).map((r) => [r.planItemId, r]));
  const visit = (rows: PlanItemInterface[]): PlanItemInterface[] => rows.flatMap((row) => {
    const rule = overrides.get(row.id);
    if (rule?.excluded) return [];
    const item = { ...row, positionId: rule?.positionId || row.positionId };
    if (row.children?.length) {
      item.children = visit(row.children);
      if (row.itemType === "header") {
        if (!item.children.length) return [];
        // Parent sections and sibling offsets both sum immediate children's seconds.
        item.seconds = item.children.reduce((sum, child) => sum + (child.seconds || 0), 0);
      }
    }
    return [item];
  });
  return visit(items);
}

export function replyConflict(times: TimeInterface[], reserved: TimeInterface[], deadlineHours: number, now: number) {
  const start = (t: TimeInterface) => new Date(t.startTime ?? NaN).getTime();
  const end = (t: TimeInterface) => new Date(t.endTime ?? t.startTime ?? NaN).getTime();
  const valid = times.filter((t) => Number.isFinite(start(t)));
  const services = valid.filter((t) => (t.serviceTimeType || "service") === "service");
  const first = Math.min(...(services.length ? services : valid).map(start));
  if ((deadlineHours > 0 && now >= first - deadlineHours * 3600000) || (valid.length && valid.every((t) => end(t) <= now))) return "closed";
  if (valid.some((t) => reserved.some((other) => start(t) === start(other) || (start(t) < end(other) && start(other) < end(t))))) return "overlap";
  return null;
}
