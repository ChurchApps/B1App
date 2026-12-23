"use client";

import React, { useState, useContext } from "react";
import {
  Card, CardContent, Typography, Stack, Button, LinearProgress, Box, Alert,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Chip
} from "@mui/material";
import { ApiHelper, DateHelper, Locale } from "@churchapps/apphelper";
import type { AssignmentInterface, PlanInterface, PositionInterface, TimeInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface PositionWithCount extends PositionInterface {
  filledCount: number;
}

export interface SignupPlanData {
  plan: PlanInterface & { signupDeadline?: string | null; showVolunteerNames?: boolean };
  positions: PositionWithCount[];
  times: TimeInterface[];
}

interface Props {
  planData: SignupPlanData;
  churchId: string;
}

export function VolunteerSignup({ planData: initialData, churchId }: Props) {
  const context = useContext(UserContext);
  const pathname = usePathname();
  const [planData, setPlanData] = useState<SignupPlanData>(initialData);
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null | undefined>(null);
  const [myAssignments, setMyAssignments] = useState<AssignmentInterface[]>([]);
  const [assignmentsLoaded, setAssignmentsLoaded] = useState(false);
  const [volunteerNames, setVolunteerNames] = useState<Record<string, string[]>>({});

  const isLoggedIn = !!context?.userChurch?.jwt;
  const { plan, positions, times } = planData;

  // Load user's assignments for this plan
  React.useEffect(() => {
    if (isLoggedIn && !assignmentsLoaded) {
      ApiHelper.get("/assignments/my", "DoingApi").then((data: AssignmentInterface[]) => {
        const planPositionIds = positions.map(p => p.id);
        const relevant = data.filter(a => planPositionIds.includes(a.positionId));
        setMyAssignments(relevant);
        setAssignmentsLoaded(true);
      });
    }
  }, [isLoggedIn, assignmentsLoaded, positions]);

  // Names of who's serving, when the plan shares them; the Api only gives them to signed-in members.
  const loadVolunteerNames = React.useCallback(async () => {
    if (!isLoggedIn || !plan.showVolunteerNames) return;
    try {
      const rows: { positionId: string; names: string[] }[] = await ApiHelper.get(`/plans/signup/${plan.id}/volunteers`, "DoingApi");
      const map: Record<string, string[]> = {};
      if (Array.isArray(rows)) rows.forEach((r) => { map[r.positionId] = r.names || []; });
      setVolunteerNames(map);
    } catch {
      // names are optional
    }
  }, [isLoggedIn, plan.id, plan.showVolunteerNames]);

  React.useEffect(() => { loadVolunteerNames(); }, [loadVolunteerNames]);

  const refreshData = async () => {
    const allPlans: SignupPlanData[] = await ApiHelper.getAnonymous("/plans/public/signup/" + churchId, "DoingApi");
    const updated = (allPlans || []).find((sp) => sp.plan.id === plan.id);
    if (updated) setPlanData(updated);

    if (isLoggedIn) {
      const data: AssignmentInterface[] = await ApiHelper.get("/assignments/my", "DoingApi");
      const planPositionIds = positions.map(p => p.id);
      setMyAssignments(data.filter((a) => planPositionIds.includes(a.positionId)));
      await loadVolunteerNames();
    }
  };

  const handleSignup = async (positionId: string) => {
    if (!isLoggedIn) return;
    setLoading(positionId);
    setMessage(null);
    try {
      await ApiHelper.post("/assignments/signup", { positionId }, "DoingApi");
      setMessage({ type: "success", text: Locale.label("serving.signup.success") });
      await refreshData();
    } catch (err) {
      const e = err as Error | undefined;
      const errMsg = e?.message || e?.toString() || Locale.label("serving.signup.failed");
      if (errMsg.includes("full")) setMessage({ type: "error", text: Locale.label("serving.signup.positionFull") });
      else if (errMsg.includes("deadline")) setMessage({ type: "error", text: Locale.label("serving.signup.deadlinePassed") });
      else if (errMsg.includes("Already")) setMessage({ type: "error", text: Locale.label("serving.signup.alreadySignedUp") });
      else setMessage({ type: "error", text: errMsg });
    }
    setLoading(null);
  };

  const handleRemove = async (assignmentId: string) => {
    setConfirmRemoveId(null);
    setLoading(assignmentId);
    setMessage(null);
    try {
      await ApiHelper.delete("/assignments/signup/" + assignmentId, "DoingApi");
      setMessage({ type: "success", text: Locale.label("serving.remove.success") });
      await refreshData();
    } catch (err) {
      const e = err as Error | undefined;
      const errMsg = e?.message || e?.toString() || Locale.label("serving.remove.failed");
      if (errMsg.includes("deadline")) setMessage({ type: "error", text: Locale.label("serving.remove.deadlinePassed") });
      else setMessage({ type: "error", text: errMsg });
    }
    setLoading(null);
  };

  const getMyAssignment = (positionId: string) => myAssignments.find(a => a.positionId === positionId);

  // The Api counts the deadline back from the first service time (#1325).
  const isDeadlinePassed = () => {
    if (!plan.signupDeadline) return false;
    return new Date() > new Date(plan.signupDeadline);
  };

  const deadlinePassed = isDeadlinePassed();

  // Group positions by category
  const categories: Record<string, PositionWithCount[]> = {};
  positions.forEach(p => {
    const cat = p.categoryName || Locale.label("serving.generalCategory");
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(p);
  });

  return (
    <>
      <Typography variant="h4" component="h1" sx={{ fontWeight: 600, mb: 1 }}>{plan.name}</Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 1 }}>
        {plan.serviceDate ? DateHelper.prettyDate(DateHelper.toDate(plan.serviceDate)) : ""}
        {times.length > 0 && (" \u00b7 " + times.map(t => t.displayName).join(", "))}
      </Typography>
      {plan.notes && <Typography variant="body2" sx={{ mb: 2 }}>{plan.notes}</Typography>}
      {deadlinePassed && <Alert severity="warning" sx={{ mb: 2 }}>{Locale.label("serving.signup.planDeadlinePassed")}</Alert>}

      {message && <Alert severity={message.type} sx={{ mb: 2 }} closeText={Locale.label("common.close")} onClose={() => setMessage(null)}>{message.text}</Alert>}

      {!isLoggedIn && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Link href={`/login/?returnUrl=${encodeURIComponent(pathname)}`}>{Locale.label("serving.logIn")}</Link> {Locale.label("serving.toSignUp")}
        </Alert>
      )}

      {Object.entries(categories).map(([category, catPositions]) => (
        <Box key={category} sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>{category}</Typography>
          <Stack spacing={2}>
            {catPositions.map(position => {
              const remaining = (position.count || 0) - position.filledCount;
              const isFull = remaining <= 0;
              const progress = (position.count || 0) > 0 ? (position.filledCount / (position.count || 0)) * 100 : 0;
              const myAssignment = getMyAssignment(position.id || "");
              const isSignedUp = !!myAssignment;
              const names = volunteerNames[position.id || ""] || [];

              return (
                <Card key={position.id} sx={{ borderRadius: 2, border: "1px solid", borderColor: isSignedUp ? "success.main" : "divider" }}>
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                      <Box sx={{ flex: 1 }}>
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{position.name}</Typography>
                          {isSignedUp && <Chip label={Locale.label("serving.signedUpChip")} color="success" size="small" />}
                        </Stack>
                        {position.description && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{position.description}</Typography>
                        )}
                        {names.length > 0 && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }} data-testid={`volunteer-names-${position.id}`}>
                            {Locale.label("serving.signedUpNames").replace("{}", names.join(", "))}
                          </Typography>
                        )}
                      </Box>
                      <Box sx={{ textAlign: "right", ml: 2 }}>
                        {isSignedUp ? (
                          <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            disabled={deadlinePassed || loading === myAssignment.id}
                            onClick={() => setConfirmRemoveId(myAssignment.id)}
                            sx={{ textTransform: "none", borderRadius: 2 }}
                          >
                            {loading === myAssignment.id ? Locale.label("serving.removing") : Locale.label("serving.removeBtn")}
                          </Button>
                        ) : (
                          <Button
                            variant="contained"
                            size="small"
                            disabled={isFull || deadlinePassed || !isLoggedIn || loading === position.id}
                            onClick={() => handleSignup(position.id || "")}
                            sx={{ textTransform: "none", borderRadius: 2 }}
                          >
                            {loading === position.id ? Locale.label("serving.signingUp") : isFull ? Locale.label("serving.full") : Locale.label("serving.signUp")}
                          </Button>
                        )}
                      </Box>
                    </Stack>
                    <Box sx={{ mt: 1.5 }}>
                      <LinearProgress
                        variant="determinate"
                        value={progress}
                        color={isFull ? "error" : "primary"}
                        sx={{ height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {remaining > 0
                          ? Locale.label("serving.slotsRemaining").replace("{remaining}", remaining.toString()).replace("{total}", (position.count || 0).toString())
                          : Locale.label("serving.allSlotsFilled").replace("{}", (position.count || 0).toString())}
                      </Typography>
                    </Box>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </Box>
      ))}

      <Dialog open={!!confirmRemoveId} onClose={() => setConfirmRemoveId(null)}>
        <DialogTitle>{Locale.label("serving.removeYourselfTitle")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{Locale.label("serving.removeYourselfPrompt")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmRemoveId(null)}>{Locale.label("common.cancel")}</Button>
          <Button onClick={() => handleRemove(confirmRemoveId || "")} color="error" variant="contained">{Locale.label("serving.removeBtn")}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
