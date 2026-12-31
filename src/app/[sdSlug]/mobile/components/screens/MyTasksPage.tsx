"use client";

import { useContext, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, Skeleton } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import type { TaskInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { EnvironmentHelper } from "@/helpers/EnvironmentHelper";
import { adminLoginUrl } from "@/helpers/adminUrl";
import { BackVerb, PageHead, Plate, PlateSection, QuietEmpty, RowList, SignInPrompt } from "../kit";
import { getActFor, type ActForPerson } from "../../helpers/actFor";
import { useChildTasks, useMyCards, useMyTasks } from "../../helpers/myRecords";
import { MyTaskSheet, TaskRow } from "./CardSheet";

interface Props {
  config: ConfigurationInterface;
}

// A child's open cards and tasks, for their parent; nothing when there are none.
const ChildTasks = ({ child, onOpen }: { child: ActForPerson; onOpen: (t: TaskInterface) => void }) => {
  const { data: cards = [] } = useMyCards(true, child.id);
  const { data: tasks = [] } = useChildTasks(child.id);
  if (cards.length + tasks.length === 0) return null;
  return (
    <PlateSection title={Locale.label("mobile.serving.forChild").replace("{}", child.name)}>
      <RowList>{[...cards, ...tasks].map((t) => <TaskRow key={t.id} task={t} onOpen={onOpen} />)}</RowList>
    </PlateSection>
  );
};

export const MyTasksPage = (_props: Props) => {
  const context = useContext(UserContext);
  const loggedIn = !!context?.user?.firstName;
  const personId = context?.person?.id || context?.userChurch?.person?.id;
  const { data: cards = [], isLoading: cardsLoading } = useMyCards(loggedIn);
  const { data: tasks = [], isLoading: tasksLoading } = useMyTasks(personId, loggedIn);
  const [open, setOpen] = useState<TaskInterface | null>(null);
  const loading = cardsLoading || tasksLoading;
  const router = useRouter();
  const deepLinkId = useSearchParams()?.get("task");

  const churchId = context?.userChurch?.church?.id;
  const jwt = context?.userChurch?.jwt;

  // A task notification lands here with ?task=<id>; open that task once the lists load (#1635).
  const listMatch = deepLinkId && !loading ? [...cards, ...tasks].find((t) => t.id === deepLinkId) : undefined;
  // A card that is not the member's own (e.g. assigned to their spouse) still opens here when they may view it (#1806).
  const needsLookup = !!deepLinkId && !loading && !!personId && !listMatch;
  const { data: linked, isFetched: linkedFetched } = useQuery<TaskInterface | null>({
    queryKey: ["/tasks/" + deepLinkId, "DoingApi", "deepLink"],
    queryFn: async () => (await ApiHelper.get("/tasks/" + deepLinkId, "DoingApi")) || null,
    enabled: needsLookup,
    retry: false
  });
  const [handingOff, setHandingOff] = useState(false);

  // A plain task that is not the member's own (e.g. one they created for someone else) opens in B1 Admin instead (#1735).
  useEffect(() => {
    if (!deepLinkId || loading || !personId) return;
    if (listMatch) { setOpen(listMatch); return; }
    if (!linkedFetched) return;
    if (linked?.id === deepLinkId && linked.workflowId) setOpen(linked);
    else if (churchId && jwt) {
      setHandingOff(true);
      window.location.replace(adminLoginUrl(EnvironmentHelper.Common.B1AdminRoot, churchId, jwt, "/serving/tasks/" + encodeURIComponent(deepLinkId)));
    }
  }, [
    deepLinkId, loading, personId, listMatch, linked, linkedFetched, churchId, jwt
  ]);
  // Hold the skeleton until a deep link is resolved, so the empty message does not flash before a hand-off.
  const resolving = needsLookup && (!linkedFetched || handingOff);

  const closeSheet = () => {
    setOpen(null);
    if (deepLinkId) router.replace("/mobile/myTasks");
  };

  if (!loggedIn) return <SignInPrompt title={Locale.label("mobile.me.tasksSignedOutTitle")} lede={Locale.label("mobile.me.tasksSignedOutBody")} />;

  return (
    <Box sx={{ pb: "24px" }}>
      <BackVerb label={Locale.label("mobile.me.backToMe")} href="/mobile/me" />
      <PageHead title={Locale.label("mobile.screenTitles.myTasks")} />
      <Plate>
        {(loading || resolving) && <PlateSection>{[0, 1, 2].map((i) => <Skeleton key={i} variant="text" height={44} />)}</PlateSection>}
        {!loading && !resolving && cards.length + tasks.length === 0 && <PlateSection><QuietEmpty>{Locale.label("mobile.me.noAssignments")}</QuietEmpty></PlateSection>}
        {!loading && cards.length > 0 && (
          <PlateSection title={Locale.label("mobile.card.cards")}>
            <RowList>{cards.map((t) => <TaskRow key={t.id} task={t} onOpen={setOpen} />)}</RowList>
          </PlateSection>
        )}
        {!loading && tasks.length > 0 && (
          <PlateSection title={Locale.label("mobile.card.tasks")}>
            <RowList>{tasks.map((t) => <TaskRow key={t.id} task={t} onOpen={setOpen} />)}</RowList>
          </PlateSection>
        )}
        {getActFor(context?.userChurch).map((child) => <ChildTasks key={child.id} child={child} onOpen={setOpen} />)}
      </Plate>
      <MyTaskSheet task={open} onClose={closeSheet} />
    </Box>
  );
};

export default MyTasksPage;
