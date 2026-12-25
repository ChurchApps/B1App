"use client";

import React, { useContext, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  TextField,
  Typography
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import RemoveIcon from "@mui/icons-material/Remove";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import { ApiHelper, DateHelper, Locale } from "@churchapps/apphelper";
import { FormSubmissionEdit } from "@churchapps/apphelper/forms";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { EventInterface, FormSubmissionInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { mobileTheme } from "../mobileTheme";
import { navigateBack } from "../util";
import { loadRegistrationCount } from "@/components/registration/registrationApi";
import { registrationWindow } from "@/components/registration/eventCapacity";
import { formatMoney } from "@/components/registration/registrationPricing";
import { RegistrationHousehold } from "@/components/registration/RegistrationHousehold";
import { RegistrationTypeSelect } from "@/components/registration/RegistrationTypeSelect";
import { useEventRegistration, type RegistrationEvent } from "@/components/registration/useEventRegistration";
import { RegistrationPaymentForm } from "@/components/registration/LazyRegistrationPaymentForm";
import { PageHead, Plate, PlateSection, QuietEmpty, Row, RowList, StatusBadge, TextLink } from "../kit";

interface Props {
  eventId: string;
  config: ConfigurationInterface;
}

const tc = mobileTheme.colors;

const formatEventTime = (event: EventInterface) => {
  if (!event.start) return "";
  const start = new Date(event.start);
  if (isNaN(start.getTime())) return "";
  const end = event.end ? new Date(event.end) : null;
  const validEnd = end && !isNaN(end.getTime()) ? end : null;
  const sameDay = !validEnd || DateHelper.prettyDate(start) === DateHelper.prettyDate(validEnd);
  if (event.allDay) return sameDay ? DateHelper.prettyDate(start) : `${DateHelper.prettyDate(start)} - ${DateHelper.prettyDate(validEnd)}`;
  if (!validEnd) return DateHelper.prettyDateTime(start);
  return `${DateHelper.prettyDateTime(start)} - ${sameDay ? DateHelper.prettyTime(validEnd) : DateHelper.prettyDateTime(validEnd)}`;
};

const StatusPlate = ({ title, heading, body }: { title: string; heading: string; body: string }) => (
  <Box>
    <PageHead title={title} />
    <Plate>
      <PlateSection>
        <Typography sx={{ fontSize: 15, fontWeight: 600, color: tc.text }}>{heading}</Typography>
        <QuietEmpty>{body}</QuietEmpty>
      </PlateSection>
    </Plate>
  </Box>
);

const Actions = ({ children }: { children: React.ReactNode }) => (
  <Box sx={{ px: { xs: "12px", md: 0 }, pt: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>{children}</Box>
);

export const EventRegisterPage = ({ eventId, config }: Props) => {
  const router = useRouter();
  const userContext = useContext(UserContext);
  const churchId = config?.church?.id || "";
  const person = userContext?.userChurch?.person;
  // The login's userChurch.person carries only the id; the full profile (name, email) is userContext.person.
  const profile = userContext?.person;
  const personId = person?.id;
  const personName = person?.name?.display || userContext?.person?.name?.display
    || [person?.name?.first, person?.name?.last].filter(Boolean).join(" ") || "";
  const isLoggedIn = !!personId;

  const { data: eventData, isLoading: loading, isError: loadError } = useQuery<{ event: RegistrationEvent | null; activeCount: number }>({
    queryKey: ["event-register", churchId, eventId],
    queryFn: async () => {
      const [eventResp, activeCount] = await Promise.all([
        ApiHelper.getAnonymous(`/events/public/${churchId}/${eventId}`, "ContentApi"),
        loadRegistrationCount(churchId, eventId)
      ]);
      return { event: (eventResp as RegistrationEvent) || null, activeCount };
    },
    enabled: !!churchId && !!eventId,
    retry: false
  });

  const event = eventData?.event ?? null;
  const activeCount = eventData?.activeCount ?? 0;

  const reg = useEventRegistration({
    churchId,
    eventId,
    event: event || {},
    isLoggedIn,
    peopleRegistered: activeCount,
    person: { id: personId, email: person?.contactInfo?.email || profile?.contactInfo?.email, firstName: person?.name?.first || profile?.name?.first, lastName: person?.name?.last || profile?.name?.last, householdId: profile?.householdId }
  });

  // A new registration changes the status Home, Me and the group event cards show.
  const queryClient = useQueryClient();
  const registrationId = reg.registration?.id;
  useEffect(() => { if (registrationId) void queryClient.invalidateQueries({ queryKey: ["/registrations/person"] }); }, [registrationId, queryClient]);

  const handleBack = () => navigateBack(router, "/mobile/dashboard");

  const { isFull } = reg;
  const currency = event?.currency;

  const windowStatus = useMemo(() => event && registrationWindow(event), [event]);

  const errorLine = (msg: string) => (
    <Typography role="alert" sx={{ mt: "12px", color: tc.error, fontSize: 14 }}>{msg}</Typography>
  );

  const registerTitle = Locale.label("mobile.screenTitles.register");

  if (loading) {
    return (
      <Box>
        <PageHead title={registerTitle} />
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 240 }}>
          <CircularProgress />
        </Box>
      </Box>
    );
  }

  if (loadError || !event) {
    return <StatusPlate title={registerTitle} heading={Locale.label("mobile.screens.eventNotFound")} body={Locale.label("mobile.screens.eventNotFoundBody")} />;
  }

  const title = event.title || registerTitle;

  if (!event.registrationEnabled) {
    return <StatusPlate title={title} heading={Locale.label("mobile.screens.registrationUnavailable")} body={Locale.label("mobile.screens.registrationUnavailableBody")} />;
  }

  if (windowStatus !== "open") {
    const dateLabel = windowStatus === "upcoming" && event.registrationOpenDate
      ? Locale.label("mobile.screens.registrationOpensOn").replace("{}", DateHelper.prettyDate(new Date(event.registrationOpenDate)))
      : Locale.label("mobile.screens.registrationHasClosed");
    return <StatusPlate title={title} heading={Locale.label("mobile.screens.registrationNotOpen")} body={dateLabel} />;
  }

  if (isFull && !event.waitlistEnabled) {
    return <StatusPlate title={title} heading={Locale.label("mobile.screens.eventIsFull")} body={Locale.label("mobile.screens.eventIsFullBody").replace("{}", String(event.capacity))} />;
  }

  const head = <PageHead title={title} lede={formatEventTime(event) || undefined} />;

  if (reg.step === "confirm" && reg.registration) {
    const waitlisted = reg.registration.status === "waitlisted";
    const pending = reg.registration.status === "pending";
    const balance = (reg.registration.totalAmount || 0) - (reg.registration.amountPaid || 0);
    const heading = waitlisted ? Locale.label("registration.waitlist.confirmedTitle") : pending ? Locale.label("registration.pendingTitle") : Locale.label("registration.confirmed");
    const badge = waitlisted ? Locale.label("mobile.registrations.statusWaitlisted") : pending ? Locale.label("mobile.registrations.statusPending") : Locale.label("mobile.registrations.statusRegistered");
    const body = waitlisted ? Locale.label("registration.waitlist.confirmedBody") : pending ? Locale.label("registration.pendingBody") : Locale.label("registration.youAreRegistered");
    return (
      <Box>
        {head}
        <Plate>
          <PlateSection>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
              <Typography component="h2" sx={{ fontSize: 18, fontWeight: 650, color: tc.text }}>
                {heading}
              </Typography>
              <StatusBadge tone={waitlisted || pending ? "warn" : "ok"} dot={!waitlisted && !pending}>
                {badge}
              </StatusBadge>
            </Box>
            <QuietEmpty sx={{ mt: "4px" }}>
              {body} {event.title}
            </QuietEmpty>
            {pending && balance > 0 && (
              <Typography sx={{ mt: "8px", fontSize: 14, color: tc.text }}>
                {Locale.label("mobile.registrations.balanceOf").replace("{}", formatMoney(balance, currency)).replace("{}", formatMoney(reg.registration.totalAmount, currency))}
              </Typography>
            )}
            {(reg.registration.totalAmount || 0) > 0 && !pending && (
              <Typography sx={{ mt: "8px", fontSize: 14, color: tc.textSecondary }}>
                {Locale.label("registration.payment.total")}: {formatMoney(reg.registration.amountPaid || 0, currency)} / {formatMoney(reg.registration.totalAmount, currency)}
              </Typography>
            )}
          </PlateSection>
          {reg.registration.members && reg.registration.members.length > 0 && (
            <PlateSection title={Locale.label("registration.registeredMembers")}>
              <RowList>
                {reg.registration.members.map((m, i: number) => <Row key={i} title={`${m.firstName} ${m.lastName}`.trim()} />)}
              </RowList>
            </PlateSection>
          )}
        </Plate>
        <Actions>
          <Button variant="contained" fullWidth onClick={handleBack}>{Locale.label("mobile.screens.done")}</Button>
        </Actions>
      </Box>
    );
  }

  const steps = ["info", "members", ...(reg.hasSelections ? ["selections"] : []), ...(event.formId ? ["questions"] : []), ...(reg.needsPayment ? ["payment"] : [])];
  const stepTitle = (name: string) => Locale.label("mobile.register.stepOf")
    .replace("{}", String(Math.max(1, steps.indexOf(reg.step) + 1)))
    .replace("{}", String(steps.length)) + " · " + name;

  const capacityLine = event.capacity ? `${activeCount} / ${event.capacity} ${Locale.label("registration.spotsWord")}` : "";
  const eventSection = (event.description || capacityLine || (isFull && event.waitlistEnabled)) ? (
    <PlateSection title={Locale.label("mobile.register.event")}>
      {event.description && <Typography sx={{ fontSize: 15, color: tc.text, whiteSpace: "pre-wrap" }}>{event.description}</Typography>}
      {capacityLine && <Typography sx={{ mt: event.description ? "8px" : 0, fontSize: 13.5, color: tc.textSecondary }}>{capacityLine}</Typography>}
      {isFull && event.waitlistEnabled && <Typography sx={{ mt: "8px", fontSize: 14, color: tc.warning }}>{Locale.label("registration.waitlist.eventFullJoin")}</Typography>}
    </PlateSection>
  ) : null;

  if (reg.step === "payment") {
    return (
      <Box>
        {head}
        <Plate>
          <PlateSection title={stepTitle(Locale.label("registration.payment.title"))}>
            <RegistrationPaymentForm {...reg.paymentProps} />
          </PlateSection>
          {eventSection}
        </Plate>
      </Box>
    );
  }

  if (reg.step === "selections") {
    return (
      <Box>
        {head}
        <Plate>
          <PlateSection title={stepTitle(Locale.label("registration.selections.title"))}>
            <RowList>
              {reg.selectionRows().map((item) => (
                <Row
                  key={item.id}
                  title={item.name}
                  subtitle={[item.price, item.description, item.remaining].filter(Boolean).join(" · ")}
                  sx={{ opacity: item.unavailable ? 0.6 : 1 }}
                  trailing={(
                    <Box sx={{ display: "flex", alignItems: "center", gap: "4px", flex: "none" }}>
                      <IconButton size="small" aria-label={Locale.label("mobile.register.decrease")} data-testid={`sel-dec-${item.id}`} {...item.decrease}>
                        <RemoveIcon fontSize="small" />
                      </IconButton>
                      <Typography data-testid={`sel-qty-${item.id}`} sx={{ minWidth: 20, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
                        {item.quantity}
                      </Typography>
                      <IconButton size="small" aria-label={Locale.label("mobile.register.increase")} data-testid={`sel-add-${item.id}`} {...item.increase}>
                        <AddIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  )}
                />
              ))}
            </RowList>
            {reg.error && errorLine(reg.error)}
          </PlateSection>
          {eventSection}
        </Plate>
        <Actions>
          <Button variant="contained" fullWidth onClick={reg.continueFromSelections} disabled={reg.isSubmitting}>{Locale.label("registration.continue")}</Button>
          <Button variant="outlined" fullWidth onClick={() => reg.setStep("members")}>{Locale.label("registration.back")}</Button>
        </Actions>
      </Box>
    );
  }

  if (reg.step === "members") {
    return (
      <Box>
        {head}
        <Plate>
          <PlateSection title={stepTitle(Locale.label("registration.additionalMembers"))}>
            <QuietEmpty sx={{ mb: "8px" }}>{Locale.label("registration.additionalMembersInfo")}</QuietEmpty>
            {reg.spotsNotice && (
              <Typography role={reg.overCapacity ? "alert" : undefined} data-testid="spots-notice" sx={{ mb: "8px", fontSize: 14, color: reg.overCapacity ? tc.warning : tc.textSecondary }}>{reg.spotsNotice}</Typography>
            )}

            <RegistrationHousehold registration={reg} currency={currency} mobileColors={tc} />

            {reg.members.length === 0 && reg.householdMembers.length === 0 && (
              <QuietEmpty sx={{ mb: "8px" }}>{Locale.label("registration.noAdditional")}</QuietEmpty>
            )}

            {reg.members.map((member, idx) => (member.personId ? null : (
              <Box key={idx} sx={{ mt: "12px" }}>
                <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                  <Box sx={{ flex: 1, display: "flex", gap: 1 }}>
                    <TextField label={Locale.label("person.firstName")} value={member.firstName} onChange={(e) => reg.updateMember(idx, "firstName", e.target.value)} size="small" fullWidth />
                    <TextField label={Locale.label("person.lastName")} value={member.lastName} onChange={(e) => reg.updateMember(idx, "lastName", e.target.value)} size="small" fullWidth />
                  </Box>
                  <IconButton aria-label={Locale.label("mobile.screens.removeMember")} onClick={() => reg.removeMember(idx)} size="small"><CloseIcon fontSize="small" /></IconButton>
                </Box>
                {reg.hasTypes && (
                  <RegistrationTypeSelect
                    fullWidth size="small" sx={{ mt: 1 }}
                    types={reg.types}
                    currency={currency}
                    value={member.registrationTypeId}
                    onChange={(id) => reg.updateMember(idx, "registrationTypeId", id)}
                    testId={`member-type-${idx}`}
                  />
                )}
              </Box>
            )))}

            <Box sx={{ mt: "12px" }}>
              <TextLink onClick={reg.addMember} disabled={reg.members.length >= 10}><PersonAddIcon sx={{ fontSize: 18 }} />{Locale.label("registration.addMember")}</TextLink>
            </Box>
            {reg.error && errorLine(reg.error)}
          </PlateSection>
          {eventSection}
        </Plate>
        <Actions>
          <Button variant="contained" fullWidth onClick={reg.continueFromMembers} disabled={reg.isSubmitting} startIcon={reg.isSubmitting ? <CircularProgress size={16} color="inherit" /> : undefined}>
            {reg.isSubmitting ? Locale.label("registration.registering")
              : (reg.hasSelections || reg.needsPayment) ? Locale.label("registration.continue")
                : Locale.label("registration.completeRegistration")}
          </Button>
          <Button variant="outlined" fullWidth onClick={() => reg.setStep("info")}>{Locale.label("registration.back")}</Button>
        </Actions>
      </Box>
    );
  }

  if (reg.step === "questions") {
    return (
      <Box>
        {head}
        <Plate>
          <PlateSection title={stepTitle(Locale.label("registration.questions"))}>
            {reg.error && errorLine(reg.error)}
            <FormSubmissionEdit
              churchId={churchId}
              addFormId=""
              unRestrictedFormId={reg.unRestrictedFormId}
              contentType="event"
              contentId={eventId}
              formSubmissionId=""
              personId={personId}
              updatedFunction={(fs?: FormSubmissionInterface) => reg.handleFormSaved(fs)}
              cancelFunction={reg.backToAttendees}
              showHeader={false}
              noBackground={true}
            />
          </PlateSection>
          {eventSection}
        </Plate>
      </Box>
    );
  }

  return (
    <Box>
      {head}
      <Plate>
        <PlateSection title={stepTitle(isLoggedIn ? Locale.label("registration.registeringAs") : Locale.label("registration.yourInformation"))}>
          {isLoggedIn ? (
            <Row
              leading={(
                <Box sx={{ width: 36, height: 36, borderRadius: "50%", bgcolor: tc.chip, color: tc.onChip, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 15, flex: "none" }}>
                  {(personName.charAt(0) || "?").toUpperCase()}
                </Box>
              )}
              title={personName || Locale.label("registration.you")}
            />
          ) : (
            <Box sx={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <TextField label={Locale.label("person.firstName")} {...reg.guestField("firstName")} fullWidth />
                <TextField label={Locale.label("person.lastName")} {...reg.guestField("lastName")} fullWidth />
              </Box>
              <TextField label={Locale.label("person.email")} type="email" autoComplete="email" {...reg.guestField("email")} fullWidth />
              <TextField label={Locale.label("mobile.screens.phoneOptional")} type="tel" autoComplete="tel" {...reg.guestField("phone")} fullWidth />
            </Box>
          )}
          {reg.hasTypes && (
            <Box sx={{ mt: "16px" }}>
              <Typography component="label" sx={{ display: "block", fontSize: 14, fontWeight: 500, color: tc.text, mb: "6px" }}>{Locale.label("registration.yourType")}</Typography>
              <RegistrationTypeSelect
                fullWidth
                types={reg.types}
                currency={currency}
                value={reg.primaryTypeId}
                onChange={reg.setPrimaryTypeId}
                testId="primary-type"
              />
            </Box>
          )}
          {reg.error && errorLine(reg.error)}
        </PlateSection>
        {eventSection}
      </Plate>
      <Actions>
        <Button variant="contained" fullWidth onClick={reg.continueFromInfo}>{Locale.label("registration.continue")}</Button>
      </Actions>
    </Box>
  );
};
