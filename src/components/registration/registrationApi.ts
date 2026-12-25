import { ApiHelper } from "@churchapps/apphelper";
import type { RegType, RegSelection } from "./registrationPricing";
import type { RegistrationInterface } from "@churchapps/helpers";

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

export interface RegistrationResult extends RegistrationInterface {
  error?: string;
  payment?: unknown;
}

export async function loadRegistrationCount(churchId: string, eventId: string): Promise<number> {
  const data: { count?: number } | null = await ApiHelper.getAnonymous(`/registrations/event/${eventId}/count?churchId=${churchId}`, "ContentApi");
  return data?.count || 0;
}

export async function loadRegistrationTypes(churchId: string, eventId: string): Promise<RegType[]> {
  const data = await ApiHelper.getAnonymous(`/registrations/types/event/${eventId}?churchId=${churchId}`, "ContentApi");
  return Array.isArray(data) ? data : [];
}

export async function loadRegistrationSelections(churchId: string, eventId: string): Promise<RegSelection[]> {
  const data = await ApiHelper.getAnonymous(`/registrations/selections/event/${eventId}?churchId=${churchId}`, "ContentApi");
  return Array.isArray(data) ? data : [];
}

type RegistrationUpdate =
  | { members: WizardMember[]; selections: { selectionId: string; quantity: number }[] }
  | { formSubmissionId: string };

export function updateRegistration(id: string | undefined, data: RegistrationUpdate): Promise<RegistrationResult | null> {
  if (!id) throw new Error("Registration ID is required");
  const config = ApiHelper.getConfig("ContentApi");
  return ApiHelper.fetchWithErrorHandling(config.url + "/registrations/" + id, {
    method: "PUT",
    headers: { Authorization: "Bearer " + config.jwt, "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
}
