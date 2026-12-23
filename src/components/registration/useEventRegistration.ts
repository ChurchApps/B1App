"use client";
import { useEffect, useMemo, useState } from "react";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { eventSpots } from "./eventCapacity";
import type { EventInterface, PersonInterface, RegistrationInterface } from "@churchapps/helpers";

// Local casts — the Wave-1 helpers interfaces are not published yet.
export interface RegType {
  id: string;
  name: string;
  description?: string;
  price: number | null;
  depositAmount?: number | null;
  capacity: number | null;
  remainingCapacity: number | null;
  minAgeYears?: number | null;
  maxAgeYears?: number | null;
  sort?: number;
  active?: boolean;
}

export interface RegSelection {
  id: string;
  name: string;
  description?: string;
  price: number | null;
  maxQuantity: number | null;
  remainingCapacity: number | null;
  sort?: number;
  active?: boolean;
}

export interface AppliedCoupon {
  code: string;
  discountType: "percent" | "amount";
  value: number;
}

export interface RegistrationPayment {
  provider?: string;
  gatewayId?: string;
  token?: string;
  customerId?: string;
  paymentMethodId?: string;
  type?: string;
  currency?: string;
  captchaPass?: string;
  payLater?: boolean;
}

export interface WizardMember {
  firstName: string;
  lastName: string;
  personId?: string;
  registrationTypeId?: string;
}

export interface HouseholdMember {
  id: string;
  firstName: string;
  lastName: string;
  birthDate?: Date | string;
}

// Events carry the church's currency, which their prices are in.
export type RegistrationEvent = EventInterface & { currency?: string; allowSelfCancel?: boolean; allowPayLater?: boolean };

// What /registrations/register returns: the registration, or a refusal; a 3DS charge adds a provider payload.
export interface RegistrationResult extends RegistrationInterface {
  error?: string;
  payment?: unknown;
}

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

export const formatMoney = (n: number | undefined, currency?: string): string => {
  const amount = Number(n) || 0;
  if (currency) {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), currencyDisplay: "narrowSymbol" }).format(amount);
    } catch { /* unknown currency code */ }
  }
  return "$" + amount.toFixed(2);
};

// ApiHelper exposes no PUT; compose one from its config + fetch wrapper.
export const apiPut = (path: string, data: unknown, apiName: string): Promise<unknown> => {
  const config = ApiHelper.getConfig(apiName);
  return ApiHelper.fetchWithErrorHandling(config.url + path, {
    method: "PUT",
    headers: { Authorization: "Bearer " + config.jwt, "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
};

const num = (v: number | string | null | undefined): number => (v == null || isNaN(Number(v)) ? 0 : Number(v));

// Mirrors the Api: a type's deposit, when below its price, is what checkout charges per attendee.
const chargeNowPrice = (t: RegType): number => {
  const deposit = num(t.depositAmount);
  return deposit > 0 && deposit < num(t.price) ? deposit : num(t.price);
};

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
  const [types, setTypes] = useState<RegType[]>([]);
  const [selections, setSelections] = useState<RegSelection[]>([]);

  const [step, setStep] = useState<RegStep>("info");
  const [guestFirstName, setGuestFirstName] = useState("");
  const [guestLastName, setGuestLastName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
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
  const [registeredPersonIds, setRegisteredPersonIds] = useState<string[]>([]);

  useEffect(() => {
    if (!churchId || !eventId) return;
    ApiHelper.getAnonymous("/registrations/types/event/" + eventId + "?churchId=" + churchId, "ContentApi")
      .then((data: RegType[]) => setTypes(Array.isArray(data) ? data : []))
      .catch(() => setTypes([]));
    ApiHelper.getAnonymous("/registrations/selections/event/" + eventId + "?churchId=" + churchId, "ContentApi")
      .then((data: RegSelection[]) => setSelections(Array.isArray(data) ? data : []))
      .catch(() => setSelections([]));
  }, [churchId, eventId]);

  const householdId = isLoggedIn ? person?.householdId : undefined;
  const selfId = person?.id;
  useEffect(() => {
    if (!householdId) {
      setHouseholdMembers([]);
      return;
    }
    ApiHelper.get("/people/household/" + householdId, "MembershipApi")
      .then((data: PersonInterface[]) => {
        const rows = Array.isArray(data) ? data : [];
        setHouseholdMembers(rows
          .filter((p) => p.id && p.id !== selfId)
          .map((p): HouseholdMember => ({ id: p.id as string, firstName: p.name?.first || "", lastName: p.name?.last || "", birthDate: p.birthDate })));
      })
      .catch(() => setHouseholdMembers([]));
  }, [householdId, selfId]);

  const signedInId = isLoggedIn ? selfId : undefined;
  useEffect(() => {
    if (!signedInId || !eventId) {
      setRegisteredPersonIds([]);
      return;
    }
    ApiHelper.get("/registrations/event/" + eventId + "/household", "ContentApi")
      .then((data: { personIds?: string[] }) => setRegisteredPersonIds(Array.isArray(data?.personIds) ? data.personIds : []))
      .catch(() => setRegisteredPersonIds([]));
  }, [signedInId, eventId]);

  const isAlreadyRegistered = (personId?: string) => !!personId && registeredPersonIds.includes(personId);
  const selfAlreadyRegistered = isAlreadyRegistered(selfId);

  const hasTypes = types.length > 0;
  const hasSelections = selections.length > 0;
  const typeMap = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);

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

  const primaryFirstName = isLoggedIn ? (person?.firstName || "") : guestFirstName;
  const primaryLastName = isLoggedIn ? (person?.lastName || "") : guestLastName;

  const addMember = () => {
    if (members.length >= 10) return;
    setMembers([...members, { firstName: "", lastName: isLoggedIn ? "" : guestLastName, registrationTypeId: "" }]);
  };
  const removeMember = (index: number) => setMembers(members.filter((_, i) => i !== index));

  // Only types that actually declare an age range can be auto-fit; an unbounded type would match everyone.
  const ageFitTypeId = (birthDate?: Date | string): string => {
    const age = ageYears(birthDate);
    if (age == null) return "";
    const fit = types.find((t) => (t.minAgeYears != null || t.maxAgeYears != null)
      && (t.minAgeYears == null || age >= t.minAgeYears)
      && (t.maxAgeYears == null || age <= t.maxAgeYears));
    return fit?.id || "";
  };

  const isHouseholdMemberSelected = (personId: string) => members.some((m) => m.personId === personId);

  const toggleHouseholdMember = (hm: HouseholdMember) => {
    if (isAlreadyRegistered(hm.id)) return;
    setMembers((prev) => (prev.some((m) => m.personId === hm.id)
      ? prev.filter((m) => m.personId !== hm.id)
      : [...prev, { firstName: hm.firstName, lastName: hm.lastName, personId: hm.id, registrationTypeId: ageFitTypeId(hm.birthDate) }]));
  };
  const updateMember = (index: number, field: keyof WizardMember, value: string) => {
    const updated = [...members];
    updated[index] = { ...updated[index], [field]: value };
    setMembers(updated);
  };

  const setQuantity = (selectionId: string, qty: number) => {
    setSelectionQty((prev) => ({ ...prev, [selectionId]: Math.max(0, qty) }));
  };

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

  const buildSelectionsPayload = () =>
    Object.entries(selectionQty)
      .filter(([, q]) => q > 0)
      .map(([selectionId, quantity]) => ({ selectionId, quantity }));

  const subtotal = useMemo(() => {
    let sum = 0;
    if (hasTypes) {
      const mp = buildMembersPayload();
      for (const m of mp) {
        const t = m.registrationTypeId ? typeMap.get(m.registrationTypeId) : undefined;
        if (t) sum += num(t.price);
      }
    }
    for (const s of selections) {
      const q = selectionQty[s.id] || 0;
      if (q > 0) sum += num(s.price) * q;
    }
    return Math.round(sum * 100) / 100;

  }, [types, selections, members, primaryTypeId, selectionQty, primaryFirstName, primaryLastName]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const d = appliedCoupon.discountType === "percent" ? (subtotal * appliedCoupon.value) / 100 : Math.min(appliedCoupon.value, subtotal);
    return Math.round(d * 100) / 100;
  }, [appliedCoupon, subtotal]);

  const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

  const dueNow = useMemo(() => {
    let sum = 0;
    if (hasTypes) {
      for (const m of buildMembersPayload()) {
        const t = m.registrationTypeId ? typeMap.get(m.registrationTypeId) : undefined;
        if (t) sum += chargeNowPrice(t);
      }
    }
    for (const s of selections) sum += num(s.price) * (selectionQty[s.id] || 0);
    return Math.min(total, Math.round(sum * 100) / 100);

  }, [
    types, selections, members, primaryTypeId, selectionQty, primaryFirstName, primaryLastName, total
  ]);

  const isWaitlistMode = useMemo(() => !!event?.waitlistEnabled, [event]);

  const needsPayment = total > 0;

  const summaryLines = useMemo(() => {
    const lines: { label: string; amount: number }[] = [];
    if (hasTypes) {
      const mp = buildMembersPayload();
      const counts = new Map<string, number>();
      for (const m of mp) if (m.registrationTypeId) counts.set(m.registrationTypeId, (counts.get(m.registrationTypeId) || 0) + 1);
      for (const [tid, count] of counts) {
        const t = typeMap.get(tid);
        if (t) lines.push({ label: `${t.name} × ${count}`, amount: num(t.price) * count });
      }
    }
    for (const s of selections) {
      const q = selectionQty[s.id] || 0;
      if (q > 0) lines.push({ label: `${s.name} × ${q}`, amount: num(s.price) * q });
    }
    return lines;

  }, [types, selections, members, primaryTypeId, selectionQty]);

  const validateInfo = (): boolean => {
    setError("");
    if (!isLoggedIn) {
      if (!guestFirstName.trim() || !guestLastName.trim()) {
        setError(Locale.label("registration.errors.namesRequired"));
        return false;
      }
      if (!guestEmail.trim()) {
        setError(Locale.label("registration.errors.emailRequired"));
        return false;
      }
    }
    if (selfAlreadyRegistered) {
      setError(Locale.label("registration.errors.alreadyRegistered"));
      return false;
    }
    if (hasTypes && !primaryTypeId) {
      setError(Locale.label("registration.errors.typeRequired"));
      return false;
    }
    return true;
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
      const memberCount = buildMembersPayload().length || 1;
      const result: CouponValidationResult = await ApiHelper.postAnonymous("/registrations/coupons/validate", { churchId, eventId, code, memberCount }, "ContentApi");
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

  const skipPaymentForWaitlist = () => overCapacity && isWaitlistMode;

  const afterQuestions = () => {
    if (needsPayment && !skipPaymentForWaitlist()) setStep("payment");
    else void submit();
  };

  const continueFromInfo = () => {
    if (!validateInfo()) return;
    setStep("members");
  };

  const continueFromMembers = async () => {
    setError("");
    if (!validateMembers()) return;
    if (overCapacity && !isWaitlistMode) {
      setError(spotsNotice());
      return;
    }
    if (hasSelections) {
      setStep("selections");
      return;
    }
    setIsSubmitting(true);
    const next = await resolveFormStep();
    setIsSubmitting(false);
    if (next === "questions") setStep("questions");
    else afterQuestions();
  };

  const continueFromSelections = async () => {
    setError("");
    setIsSubmitting(true);
    const next = await resolveFormStep();
    setIsSubmitting(false);
    if (next === "questions") setStep("questions");
    else afterQuestions();
  };

  const handleFormSaved = (fs?: { id?: string }) => {
    setFormSubmissionId(fs?.id);
    if (needsPayment && !skipPaymentForWaitlist()) setStep("payment");
    else void submit(undefined, fs?.id);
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
      else payload.guestInfo = { firstName: guestFirstName.trim(), lastName: guestLastName.trim(), email: guestEmail.trim(), phone: guestPhone.trim() || undefined };

      const mp = buildMembersPayload();
      if (mp.length > 0) payload.members = mp;
      const sel = buildSelectionsPayload();
      if (sel.length > 0) payload.selections = sel;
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
      if (result?.payment && result?.status === "pending") {
        setRegistration(result);
        return result;
      }
      setRegistration(result);
      setStep("confirm");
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

  return {
    // data
    types,
    selections,
    hasTypes,
    hasSelections,
    typeMap,
    // state
    step,
    setStep,
    guestFirstName,
    setGuestFirstName,
    guestLastName,
    setGuestLastName,
    guestEmail,
    setGuestEmail,
    guestPhone,
    setGuestPhone,
    primaryTypeId,
    setPrimaryTypeId,
    members,
    addMember,
    removeMember,
    updateMember,
    householdMembers,
    isHouseholdMemberSelected,
    isAlreadyRegistered,
    selfAlreadyRegistered,
    toggleHouseholdMember,
    selectionQty,
    setQuantity,
    couponCode,
    setCouponCode,
    appliedCoupon,
    couponError,
    applyCoupon,
    removeCoupon,
    error,
    setError,
    isSubmitting,
    registration,
    unRestrictedFormId,
    formSubmissionId,
    // pricing
    subtotal,
    discountAmount,
    total,
    dueNow,
    needsPayment,
    summaryLines,
    isWaitlistMode,
    // capacity
    spotsLeft,
    isFull,
    overCapacity,
    spotsNotice: spotsNotice(),
    // navigation
    continueFromInfo,
    continueFromMembers,
    continueFromSelections,
    handleFormSaved,
    submit,
    finishConfirm,
    primaryFirstName,
    primaryLastName
  };
}
