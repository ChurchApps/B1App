"use client";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { eventSpots } from "./eventCapacity";
import { apiGetList } from "@/helpers/apiGetList";
import { loadRegistrationSelections, loadRegistrationTypes, type RegistrationPayment, type RegistrationResult, type WizardMember } from "./registrationApi";
import { formatMoney, registrationPricing, selectionChoices, soldOut, type AppliedCoupon } from "./registrationPricing";
import type { RegistrationPaymentProps } from "./RegistrationPaymentForm";
import type { EventInterface, PersonInterface } from "@churchapps/helpers";

export interface HouseholdMember {
  id: string;
  firstName: string;
  lastName: string;
  birthDate?: Date | string;
}

// Events carry the church's currency, which their prices are in.
export type RegistrationEvent = EventInterface & { currency?: string; allowSelfCancel?: boolean; allowPayLater?: boolean };

interface CouponValidationResult {
  valid?: boolean;
  discountType: "percent" | "amount";
  value?: number | string;
  reason?: string;
}

interface RegistrationPayload {
  churchId: string;
  eventId: string;
  personId?: string;
  guestInfo?: { firstName: string; lastName: string; email: string; phone?: string };
  members?: WizardMember[];
  selections?: { selectionId: string; quantity: number }[];
  couponCode?: string;
  formSubmissionId?: string;
}

export type RegStep = "info" | "members" | "selections" | "questions" | "payment" | "confirm";

export interface WizardPerson {
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  householdId?: string;
}

interface Params {
  churchId: string;
  eventId: string;
  event: RegistrationEvent | null;
  isLoggedIn: boolean;
  person?: WizardPerson;
  /** People already registered, from /registrations/event/:id/count. */
  peopleRegistered: number;
}

function useRegistrationOptions<T>(churchId: string, eventId: string, load: (churchId: string, eventId: string) => Promise<T[]>) {
  const [result, setResult] = useState<{ churchId: string; eventId: string; rows: T[] }>();
  useEffect(() => {
    if (!churchId || !eventId) return;
    let active = true;
    load(churchId, eventId).catch(() => []).then((rows) => { if (active) setResult({ churchId, eventId, rows }); });
    return () => { active = false; };
  }, [churchId, eventId, load]);
  return result && result.churchId === churchId && result.eventId === eventId ? result.rows : [];
}

const ageYears = (birthDate?: Date | string): number | null => {
  if (!birthDate) return null;
  const bd = new Date(birthDate);
  if (isNaN(bd.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - bd.getFullYear();
  const m = now.getMonth() - bd.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < bd.getDate())) age--;
  return age;
};

export function useEventRegistration({ churchId, eventId, event, isLoggedIn, person, peopleRegistered }: Params) {
  const types = useRegistrationOptions(churchId, eventId, loadRegistrationTypes);
  const selections = useRegistrationOptions(churchId, eventId, loadRegistrationSelections);

  const [step, setStep] = useState<RegStep>("info");
  const [guest, setGuest] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const guestField = (field: keyof typeof guest) => ({
    value: guest[field],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setGuest((current) => ({ ...current, [field]: value }));
    }
  });
  const [primaryTypeId, setPrimaryTypeId] = useState<string>("");
  const [members, setMembers] = useState<WizardMember[]>([]);
  const [selectionQty, setSelectionQty] = useState<Record<string, number>>({});
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registration, setRegistration] = useState<RegistrationResult | null>(null);
  const [unRestrictedFormId, setUnRestrictedFormId] = useState("");
  const [formSubmissionId, setFormSubmissionId] = useState<string | undefined>(undefined);
  const [householdMembers, setHouseholdMembers] = useState<HouseholdMember[]>([]);
  const [registeredPersonIds, setRegisteredPersonIds] = useState<Set<string>>(() => new Set());

  const householdId = isLoggedIn ? person?.householdId : undefined;
  const selfId = person?.id;
  useEffect(() => {
    if (!householdId) {
      setHouseholdMembers([]);
      return;
    }
    let active = true;
    apiGetList<PersonInterface>("/people/household/" + householdId, "MembershipApi")
      .catch(() => [])
      .then((people) => {
        if (!active) return;
        setHouseholdMembers(people.flatMap((p) => p.id && p.id !== selfId
          ? [{ id: p.id, firstName: p.name?.first || "", lastName: p.name?.last || "", birthDate: p.birthDate }]
          : []));
      });
    return () => { active = false; };
  }, [householdId, selfId]);

  const signedInId = isLoggedIn ? selfId : undefined;
  useEffect(() => {
    if (!signedInId || !eventId) {
      setRegisteredPersonIds(new Set());
      return;
    }
    let active = true;
    ApiHelper.get("/registrations/event/" + eventId + "/household", "ContentApi")
      .catch(() => null)
      .then((data: { personIds?: string[] } | null) => {
        if (active) setRegisteredPersonIds(new Set(Array.isArray(data?.personIds) ? data.personIds : []));
      });
    return () => { active = false; };
  }, [signedInId, eventId]);

  const householdChoices = useMemo(() => {
    const indexes = new Map(members.map((member, index) => [member.personId, index]));
    return householdMembers.map((member) => ({
      ...member,
      registered: registeredPersonIds.has(member.id),
      memberIndex: indexes.get(member.id)
    }));
  }, [householdMembers, members, registeredPersonIds]);

  const selfAlreadyRegistered = !!selfId && registeredPersonIds.has(selfId);
  const hasTypes = types.length > 0;
  const hasSelections = selections.length > 0;

  // The registrant takes a spot too.
  const partySize = 1 + members.length;
  const { spotsLeft, isFull, overCapacity } = eventSpots(event?.capacity, peopleRegistered, partySize);
  const spotsNotice = (): string => {
    if (spotsLeft === null) return "";
    if (!overCapacity) return Locale.label("registration.spotsLeft").replace("{}", String(spotsLeft));
    if (isFull && event?.waitlistEnabled) return Locale.label("registration.waitlist.eventFullJoin");
    return Locale.label(event?.waitlistEnabled ? "registration.waitlist.groupTooBig" : "registration.errors.notEnoughSpots")
      .replace("{0}", String(spotsLeft)).replace("{1}", String(partySize));
  };

  const primaryFirstName = isLoggedIn ? (person?.firstName || "") : guest.firstName;
  const primaryLastName = isLoggedIn ? (person?.lastName || "") : guest.lastName;
  const primaryName = (primaryFirstName + " " + primaryLastName).trim();

  const addMember = () => {
    if (members.length >= 10) return;
    setMembers((current) => [...current, { firstName: "", lastName: isLoggedIn ? "" : guest.lastName, registrationTypeId: "" }]);
  };
  const removeMember = (index: number) => setMembers((current) => current.filter((_, i) => i !== index));

  // Only types that actually declare an age range can be auto-fit; an unbounded type would match everyone.
  const ageFitTypeId = (birthDate?: Date | string): string => {
    const age = ageYears(birthDate);
    if (age == null) return "";
    const fit = types.find((t) => (t.minAgeYears != null || t.maxAgeYears != null)
      && (t.minAgeYears == null || age >= t.minAgeYears)
      && (t.maxAgeYears == null || age <= t.maxAgeYears));
    return fit?.id || "";
  };

  const toggleHouseholdMember = (hm: HouseholdMember) => {
    if (registeredPersonIds.has(hm.id)) return;
    setMembers((prev) => (prev.some((m) => m.personId === hm.id)
      ? prev.filter((m) => m.personId !== hm.id)
      : [...prev, { firstName: hm.firstName, lastName: hm.lastName, personId: hm.id, registrationTypeId: ageFitTypeId(hm.birthDate) }]));
  };
  const updateMember = (index: number, field: keyof WizardMember, value: string) => {
    setMembers((current) => current.map((member, i) => i === index ? { ...member, [field]: value } : member));
  };

  const setQuantity = (selectionId: string, qty: number) => {
    setSelectionQty((prev) => ({ ...prev, [selectionId]: Math.max(0, qty) }));
  };

  const selectionRows = () => selections.map((selection) => {
    const { id, name, description, price, remainingCapacity, maxQuantity } = selection;
    const quantity = selectionQty[id] || 0;
    const unavailable = soldOut(selection);
    return {
      id,
      name,
      description,
      quantity,
      unavailable,
      price: price != null && price > 0 ? formatMoney(price, event?.currency) : Locale.label("registration.free"),
      remaining: remainingCapacity != null ? Locale.label("registration.remaining").replace("{}", String(remainingCapacity)) : "",
      decrease: { disabled: unavailable || quantity <= 0, onClick: () => setQuantity(id, quantity - 1) },
      increase: { disabled: unavailable || quantity >= (maxQuantity ?? 99), onClick: () => setQuantity(id, quantity + 1) }
    };
  });

  const buildMembersPayload = (): WizardMember[] => {
    // The registrant is always the first attendee, with or without attendee types.
    const primary: WizardMember = { firstName: primaryFirstName.trim(), lastName: primaryLastName.trim() };
    if (isLoggedIn && person?.id) primary.personId = person.id;
    if (hasTypes && primaryTypeId) primary.registrationTypeId = primaryTypeId;
    const extra = members.map((m) => {
      const out: WizardMember = { firstName: m.firstName.trim(), lastName: m.lastName.trim() };
      if (m.personId) out.personId = m.personId;
      if (m.registrationTypeId) out.registrationTypeId = m.registrationTypeId;
      return out;
    });
    return [primary, ...extra];
  };

  const pricing = useMemo(() => registrationPricing({
    types,
    attendeeTypeIds: [primaryTypeId, ...members.map((member) => member.registrationTypeId)],
    selections,
    quantities: selectionQty,
    coupon: appliedCoupon
  }), [types, primaryTypeId, members, selections, selectionQty, appliedCoupon]);

  const isWaitlistMode = !!event?.waitlistEnabled;
  const needsPayment = pricing.total > 0;

  const infoError = () => {
    if (!isLoggedIn && (!guest.firstName.trim() || !guest.lastName.trim())) return Locale.label("registration.errors.namesRequired");
    if (!isLoggedIn && !guest.email.trim()) return Locale.label("registration.errors.emailRequired");
    if (selfAlreadyRegistered) return Locale.label("registration.errors.alreadyRegistered");
    if (hasTypes && !primaryTypeId) return Locale.label("registration.errors.typeRequired");
    return "";
  };

  const validateMembers = (): boolean => {
    for (const m of members) {
      if (!m.firstName.trim() || !m.lastName.trim()) {
        setError(Locale.label("registration.errors.memberNamesRequired"));
        return false;
      }
      if (hasTypes && !m.registrationTypeId) {
        setError(Locale.label("registration.errors.typeRequired"));
        return false;
      }
    }
    return true;
  };

  const applyCoupon = async () => {
    setCouponError("");
    const code = couponCode.trim();
    if (!code) return;
    try {
      const result: CouponValidationResult = await ApiHelper.postAnonymous("/registrations/coupons/validate", { churchId, eventId, code, memberCount: partySize }, "ContentApi");
      if (result?.valid) {
        setAppliedCoupon({ code, discountType: result.discountType, value: Number(result.value) });
      } else {
        setAppliedCoupon(null);
        setCouponError(Locale.label("registration.coupon." + (result?.reason || "invalid"), Locale.label("registration.coupon.invalid")));
      }
    } catch {
      setAppliedCoupon(null);
      setCouponError(Locale.label("registration.coupon.invalid"));
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError("");
  };

  // Resolve whether the questions step applies; returns "questions" | "next".
  const resolveFormStep = async (): Promise<"questions" | "next"> => {
    if (!event?.formId) return "next";
    try {
      const formData: { restricted?: boolean } = await ApiHelper.get("/forms/standalone/" + event.formId + "?churchId=" + churchId, "MembershipApi");
      if (formData?.restricted) return "next";
      setUnRestrictedFormId(event.formId);
      return "questions";
    } catch {
      return "next";
    }
  };

  const afterQuestions = (savedFormId?: string) => {
    if (needsPayment && !(overCapacity && isWaitlistMode)) setStep("payment");
    else void submit(undefined, savedFormId);
  };

  const continueFromInfo = () => {
    const message = infoError();
    setError(message);
    if (!message) setStep("members");
  };

  const continueToQuestions = async () => {
    setIsSubmitting(true);
    const next = await resolveFormStep();
    setIsSubmitting(false);
    if (next === "questions") setStep("questions");
    else afterQuestions();
  };

  const continueFromMembers = async () => {
    setError("");
    if (!validateMembers()) return;
    if (overCapacity && !isWaitlistMode) {
      setError(spotsNotice());
      return;
    }
    if (hasSelections) setStep("selections");
    else await continueToQuestions();
  };

  const continueFromSelections = () => {
    setError("");
    return continueToQuestions();
  };

  const handleFormSaved = (fs?: { id?: string }) => {
    setFormSubmissionId(fs?.id);
    afterQuestions(fs?.id);
  };

  const mapError = (result: RegistrationResult | { status?: string; error?: string } | null): string => {
    if (result?.status === "full") return Locale.label("registration.errors.eventFull");
    if (result?.status === "type-full") return Locale.label("registration.errors.typeFull");
    if (result?.status === "selection-full") return Locale.label("registration.errors.selectionFull");
    if (result?.status === "already-registered") return Locale.label("registration.errors.memberAlreadyRegistered");
    return result?.error || Locale.label("registration.errors.registrationFailed");
  };

  const submit = async (payment?: RegistrationPayment, fsIdOverride?: string): Promise<RegistrationResult | null> => {
    setError("");
    if (!validateMembers()) return null;
    setIsSubmitting(true);
    try {
      const payload: RegistrationPayload & RegistrationPayment = { churchId, eventId };
      if (isLoggedIn) payload.personId = person?.id;
      else payload.guestInfo = { firstName: guest.firstName.trim(), lastName: guest.lastName.trim(), email: guest.email.trim(), phone: guest.phone.trim() || undefined };

      payload.members = buildMembersPayload();
      const choices = selectionChoices(selectionQty);
      if (choices.length > 0) payload.selections = choices;
      if (appliedCoupon) payload.couponCode = appliedCoupon.code;
      const fsId = fsIdOverride ?? formSubmissionId;
      if (fsId) payload.formSubmissionId = fsId;
      if (payment) Object.assign(payload, payment);

      const result: RegistrationResult = isLoggedIn
        ? await ApiHelper.post("/registrations/register", payload, "ContentApi")
        : await ApiHelper.postAnonymous("/registrations/register", payload, "ContentApi");
      if (result?.error) {
        const message = mapError(result);
        setError(message);
        return { ...result, error: message };
      }
      // 3DS: server returns a pending registration with a charge payload for the client to finalize.
      setRegistration(result);
      if (!(result?.payment && result.status === "pending")) setStep("confirm");
      return result;
    } catch (e) {
      // ApiHelper throws on a refusal with the response body as the message; show the server's reason.
      let body: RegistrationResult | null = null;
      try { body = JSON.parse((e as Error | undefined)?.message as string); } catch { /* not a JSON body */ }
      const message = mapError(body);
      setError(message);
      // The payment step shows its own errors, so it needs the reason and not just "nothing came back".
      return { error: message } as RegistrationResult;
    } finally {
      setIsSubmitting(false);
    }
  };

  const finishConfirm = (result: RegistrationResult | null) => {
    setRegistration(result);
    setStep("confirm");
  };

  const backToAttendees = () => setStep(hasSelections ? "selections" : "members");
  const paymentProps: RegistrationPaymentProps = {
    churchId,
    personId: signedInId,
    personEmail: isLoggedIn ? person?.email : guest.email,
    personName: primaryName,
    amount: pricing.total,
    currency: event?.currency,
    summaryLines: pricing.summaryLines,
    subtotal: pricing.subtotal,
    dueNow: pricing.dueNow,
    coupon: {
      code: couponCode,
      setCode: setCouponCode,
      applied: appliedCoupon,
      discount: pricing.discountAmount,
      error: couponError,
      apply: applyCoupon,
      remove: removeCoupon
    },
    onPay: submit,
    onFinalized: finishConfirm,
    onBack: backToAttendees,
    onPayLater: () => submit({ payLater: true }),
    allowPayLater: !!event?.allowPayLater
  };

  return {
    // data
    types,
    selectionRows,
    hasTypes,
    hasSelections,
    // state
    step,
    setStep,
    guestField,
    primaryTypeId,
    setPrimaryTypeId,
    members,
    addMember,
    removeMember,
    updateMember,
    householdMembers: householdChoices,
    selfAlreadyRegistered,
    toggleHouseholdMember,
    error,
    isSubmitting,
    registration,
    unRestrictedFormId,
    paymentProps,
    needsPayment,
    // capacity
    isFull,
    overCapacity,
    spotsNotice: spotsNotice(),
    // navigation
    continueFromInfo,
    continueFromMembers,
    continueFromSelections,
    handleFormSaved,
    backToAttendees,
    primaryName
  };
}
