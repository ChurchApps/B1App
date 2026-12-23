import { Locale } from "@churchapps/apphelper";

// Labels for values stored in English. A value without a label (a church's own status, say) shows as stored.
const valueLabel = (prefix: string, value?: string) => (value ? Locale.label(prefix + "." + value, value) : "");

export const donationMethodLabel = (method?: string) => valueLabel("mobile.giving.methods", method);
export const gradeLabel = (grade?: string) => valueLabel("checkin.guestRegister.grades", grade);
export const householdRoleLabel = (role?: string) => valueLabel("checkin.guestRegister.householdRoles", role);
export const membershipStatusLabel = (status?: string) => valueLabel("mobile.membershipStatuses", status);
export const registrationStatusLabel = (status?: string) => valueLabel("registration.statuses", status);
