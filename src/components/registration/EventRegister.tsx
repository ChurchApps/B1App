"use client";
import { useContext, useEffect, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider, Icon, IconButton,
  LinearProgress, Stack, TextField, Typography
} from "@mui/material";
import { DateHelper, Locale } from "@churchapps/apphelper";
import { FormSubmissionEdit } from "@churchapps/apphelper/forms";
import type { FormSubmissionInterface } from "@churchapps/helpers";
import UserContext from "@/context/UserContext";
import { loadRegistrationCount } from "./registrationApi";
import { registrationWindow } from "./eventCapacity";
import { formatMoney } from "./registrationPricing";
import { RegistrationPaymentForm } from "./LazyRegistrationPaymentForm";
import { RegistrationHousehold } from "./RegistrationHousehold";
import { RegistrationTypeSelect } from "./RegistrationTypeSelect";
import { useEventRegistration, type RegistrationEvent } from "./useEventRegistration";
import { registrationStatusLabel } from "@/helpers/valueLabels";
interface Props {
  churchId: string;
  eventId: string;
  event: RegistrationEvent;
}

export function EventRegister({ churchId, eventId, event }: Props) {
  const context = useContext(UserContext);
  const isLoggedIn = !!context?.person;
  const [activeCount, setActiveCount] = useState(0);
  // The server renders in its own time zone; show the event time once the page is running in the visitor's.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);

  const currency = event.currency;
  const reg = useEventRegistration({
    churchId,
    eventId,
    event,
    peopleRegistered: activeCount,
    isLoggedIn,
    person: {
      id: context?.person?.id,
      email: context?.person?.contactInfo?.email,
      firstName: context?.person?.name?.first,
      lastName: context?.person?.name?.last,
      householdId: context?.person?.householdId
    }
  });

  useEffect(() => {
    let active = true;
    loadRegistrationCount(churchId, eventId).then((count) => { if (active) setActiveCount(count); });
    return () => { active = false; };
  }, [eventId, churchId]);

  const { isFull } = reg;

  const windowStatus = registrationWindow(event);

  const getDisplayTime = () => {
    if (!event.start || !hydrated) return "";
    if (event.allDay) {
      const start = DateHelper.prettyDate(event.start);
      const end = DateHelper.prettyDate(event.end as Date);
      return start === end ? start : `${start} - ${end}`;
    }
    const start = DateHelper.prettyDateTime(event.start);
    if (!event.end) return start;
    const sameDay = DateHelper.prettyDate(event.start) === DateHelper.prettyDate(event.end as Date);
    return `${start} - ${sameDay ? DateHelper.prettyTime(event.end as Date) : DateHelper.prettyDateTime(event.end as Date)}`;
  };

  if (windowStatus !== "open") {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ textAlign: "center", py: 4 }}>
          <Icon sx={{ fontSize: 48, color: "grey.400", mb: 1 }}>event_busy</Icon>
          <Typography variant="h6" component="h1">{Locale.label("registration.notOpen")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {windowStatus === "upcoming" && event.registrationOpenDate
              ? Locale.label("registration.opensOn").replace("{}", hydrated ? DateHelper.prettyDate(event.registrationOpenDate) : "")
              : Locale.label("registration.closed")}
          </Typography>
        </CardContent>
      </Card>
    );
  }

  if (isFull && !event.waitlistEnabled) {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ textAlign: "center", py: 4 }}>
          <Icon sx={{ fontSize: 48, color: "error.main", mb: 1 }}>group_off</Icon>
          <Typography variant="h6" component="h1">{Locale.label("registration.eventFull")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {Locale.label("registration.capacityReached").replace("{}", String(event.capacity))}
          </Typography>
        </CardContent>
      </Card>
    );
  }

  // Confirmation step
  if (reg.step === "confirm" && reg.registration) {
    const waitlisted = reg.registration.status === "waitlisted";
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ textAlign: "center", py: 4 }}>
          <Icon sx={{ fontSize: 48, color: waitlisted ? "warning.main" : "success.main", mb: 1 }}>{waitlisted ? "hourglass_top" : "check_circle"}</Icon>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
            {waitlisted ? Locale.label("registration.waitlist.confirmedTitle") : Locale.label("registration.confirmed")}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            {waitlisted ? Locale.label("registration.waitlist.confirmedBody") : Locale.label("registration.youAreRegistered")} <b>{event.title}</b>
          </Typography>
          <Divider sx={{ my: 2 }} />
          <Stack spacing={1} sx={{ textAlign: "left" }}>
            <Typography variant="body2"><b>{Locale.label("registration.event")}:</b> {event.title}</Typography>
            <Typography variant="body2"><b>{Locale.label("common.date")}:</b> {getDisplayTime()}</Typography>
            <Typography variant="body2" component="div"><b>{Locale.label("registration.status")}:</b> <Chip label={registrationStatusLabel(reg.registration.status)} size="small" color={waitlisted ? "warning" : "success"} /></Typography>
            {(reg.registration.totalAmount || 0) > 0 && (
              <Typography variant="body2"><b>{Locale.label("registration.payment.total")}:</b> {formatMoney(reg.registration.amountPaid || 0, currency)} / {formatMoney(reg.registration.totalAmount, currency)}</Typography>
            )}
            {reg.registration.members && reg.registration.members.length > 0 && (
              <>
                <Typography variant="body2" sx={{ fontWeight: 600, mt: 1 }}>{Locale.label("registration.registeredMembers")}:</Typography>
                {reg.registration.members.map((m, i: number) => (
                  <Typography key={i} variant="body2">- {m.firstName} {m.lastName}</Typography>
                ))}
              </>
            )}
          </Stack>
        </CardContent>
      </Card>
    );
  }

  // Payment step
  if (reg.step === "payment") {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent>
          <RegistrationPaymentForm {...reg.paymentProps} />
        </CardContent>
      </Card>
    );
  }

  // Selections step
  if (reg.step === "selections") {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>{Locale.label("registration.selections.title")}</Typography>
          <Stack spacing={2}>
            {reg.selectionRows().map((item) => (
              <Box key={item.id} sx={{ p: 2, border: "1px solid", borderColor: "divider", borderRadius: 1, opacity: item.unavailable ? 0.6 : 1 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{item.name}</Typography>
                  <Typography variant="subtitle1">{item.price}</Typography>
                </Box>
                {item.description && <Typography variant="body2" color="text.secondary">{item.description}</Typography>}
                {item.remaining && <Typography variant="caption" color="text.secondary">{item.remaining}</Typography>}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
                  <IconButton size="small" data-testid={`sel-dec-${item.id}`} {...item.decrease}><Icon>remove</Icon></IconButton>
                  <Typography data-testid={`sel-qty-${item.id}`}>{item.quantity}</Typography>
                  <IconButton size="small" data-testid={`sel-add-${item.id}`} {...item.increase}><Icon>add</Icon></IconButton>
                </Box>
              </Box>
            ))}
          </Stack>
          {reg.error && <Alert severity="error" sx={{ mt: 2 }}>{reg.error}</Alert>}
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="outlined" onClick={() => reg.setStep("members")}>{Locale.label("registration.back")}</Button>
            <Button variant="contained" fullWidth onClick={reg.continueFromSelections} disabled={reg.isSubmitting}>{Locale.label("registration.continue")}</Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  // Members step
  if (reg.step === "members") {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>{Locale.label("registration.additionalMembers")}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {Locale.label("registration.additionalMembersInfo")}
          </Typography>
          {reg.spotsNotice && (reg.overCapacity
            ? <Alert severity="warning" sx={{ mb: 2 }} data-testid="spots-notice">{reg.spotsNotice}</Alert>
            : <Typography variant="body2" sx={{ mb: 2 }} data-testid="spots-notice">{reg.spotsNotice}</Typography>)}

          <RegistrationHousehold registration={reg} currency={currency} />

          {reg.members.map((member, index) => (member.personId ? null : (
            <Box key={index} sx={{ display: "flex", gap: 1, mb: 1, alignItems: "center", flexWrap: "wrap" }}>
              <TextField
                label={Locale.label("person.firstName")}
                value={member.firstName}
                onChange={(e) => reg.updateMember(index, "firstName", e.target.value)}
                size="small"
                required
                sx={{ flex: 1, minWidth: 120 }}
              />
              <TextField
                label={Locale.label("person.lastName")}
                value={member.lastName}
                onChange={(e) => reg.updateMember(index, "lastName", e.target.value)}
                size="small"
                required
                sx={{ flex: 1, minWidth: 120 }}
              />
              {reg.hasTypes && (
                <RegistrationTypeSelect
                  size="small" sx={{ minWidth: 160 }}
                  types={reg.types}
                  currency={currency}
                  value={member.registrationTypeId}
                  onChange={(id) => reg.updateMember(index, "registrationTypeId", id)}
                  testId={`member-type-${index}`}
                />
              )}
              <IconButton size="small" onClick={() => reg.removeMember(index)}>
                <Icon>close</Icon>
              </IconButton>
            </Box>
          )))}

          <Button
            variant="outlined"
            onClick={reg.addMember}
            startIcon={<Icon>person_add</Icon>}
            disabled={reg.members.length >= 10}
            size="small"
            sx={{ mb: 2 }}
          >
            {Locale.label("registration.addMember")}
          </Button>

          {reg.error && <Alert severity="error" sx={{ mb: 1 }}>{reg.error}</Alert>}

          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="outlined" onClick={() => reg.setStep("info")}>{Locale.label("registration.back")}</Button>
            <Button
              variant="contained"
              onClick={reg.continueFromMembers}
              disabled={reg.isSubmitting}
              fullWidth
              startIcon={<Icon>{reg.isSubmitting ? "hourglass_empty" : "how_to_reg"}</Icon>}
            >
              {reg.isSubmitting ? Locale.label("registration.registering")
                : (reg.hasSelections || reg.needsPayment) ? Locale.label("registration.continue")
                  : Locale.label("registration.completeRegistration")}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  // Questions step
  if (reg.step === "questions") {
    return (
      <Card sx={{ borderRadius: 2 }}>
        <CardContent>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>{Locale.label("registration.questions")}</Typography>
          {reg.error && <Alert severity="error" sx={{ mb: 1 }}>{reg.error}</Alert>}
          <FormSubmissionEdit
            churchId={churchId}
            addFormId=""
            unRestrictedFormId={reg.unRestrictedFormId}
            contentType="event"
            contentId={eventId}
            formSubmissionId=""
            personId={context?.person?.id}
            updatedFunction={(fs?: FormSubmissionInterface) => reg.handleFormSaved(fs)}
            cancelFunction={reg.backToAttendees}
            showHeader={false}
            noBackground={true}
          />
        </CardContent>
      </Card>
    );
  }

  // Info step (default)
  const capacityPct = event.capacity ? Math.min((activeCount / event.capacity) * 100, 100) : 0;

  return (
    <Card sx={{ borderRadius: 2 }}>
      <CardContent>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700, mb: 1 }}>{event.title}</Typography>
        <Typography variant="body2" component="div" color="text.secondary" sx={{ mb: 1 }}>
          <Icon sx={{ fontSize: 16, verticalAlign: "text-bottom", mr: 0.5 }}>schedule</Icon>
          {getDisplayTime()}
        </Typography>

        {event.description && (
          <Typography variant="body2" sx={{ mb: 2 }}>{event.description}</Typography>
        )}

        {isFull && event.waitlistEnabled && (
          <Alert severity="warning" sx={{ mb: 2 }} icon={<Icon>hourglass_top</Icon>}>
            {Locale.label("registration.waitlist.eventFullJoin")}
          </Alert>
        )}

        {!!event.capacity && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary">
              {Locale.label("registration.spotsFilled").replace("{0}", String(activeCount)).replace("{1}", String(event.capacity))}
            </Typography>
            <LinearProgress
              variant="determinate"
              value={capacityPct}
              color={capacityPct >= 90 ? "warning" : "primary"}
              sx={{ mt: 0.5 }}
            />
          </Box>
        )}

        <Divider sx={{ my: 2 }} />

        {isLoggedIn ? (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{Locale.label("registration.registeringAs")}:</Typography>
            <Typography variant="body1" sx={{ fontWeight: 600 }}>
              {context.person?.name?.display || ""}
            </Typography>
          </Box>
        ) : (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{Locale.label("registration.yourInformation")}:</Typography>
            <Box sx={{ display: "flex", gap: 2, mb: 1 }}>
              <TextField label={Locale.label("person.firstName")} {...reg.guestField("firstName")} size="small" required fullWidth />
              <TextField label={Locale.label("person.lastName")} {...reg.guestField("lastName")} size="small" required fullWidth />
            </Box>
            <Box sx={{ display: "flex", gap: 2 }}>
              <TextField label={Locale.label("person.email")} type="email" {...reg.guestField("email")} size="small" required fullWidth />
              <TextField label={Locale.label("registration.phone")} type="tel" {...reg.guestField("phone")} size="small" fullWidth />
            </Box>
          </Box>
        )}

        {reg.hasTypes && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{Locale.label("registration.yourType")}:</Typography>
            <RegistrationTypeSelect
              fullWidth size="small"
              types={reg.types}
              currency={currency}
              value={reg.primaryTypeId}
              onChange={reg.setPrimaryTypeId}
              testId="primary-type"
            />
          </Box>
        )}

        {reg.error && <Alert severity="error" sx={{ mb: 1 }}>{reg.error}</Alert>}

        <Button variant="contained" onClick={reg.continueFromInfo} fullWidth size="large" startIcon={<Icon>how_to_reg</Icon>} sx={{ mt: 1 }}>
          {Locale.label("registration.continue")}
        </Button>
      </CardContent>
    </Card>
  );
}
