import type { PersonInterface } from "@churchapps/helpers";

export type Notify = (message: string, severity: "success" | "error" | "info") => void;
export const fieldStack = { display: "flex", flexDirection: "column", gap: "14px", pt: "6px" } as const;

type EditableField = `name.${keyof PersonInterface["name"]}` | `contactInfo.${keyof PersonInterface["contactInfo"]}` | "photo" | "birthDate" | "anniversary";

export const fieldLabelKeys = {
  "name.prefix": "checkin.guestRegister.personTitle",
  "name.first": "person.firstName",
  "name.middle": "mobile.profileEdit.middleName",
  "name.last": "person.lastName",
  photo: "mobile.profileEdit.photo",
  birthDate: "mobile.profileEdit.birthDate",
  anniversary: "mobile.profileEdit.anniversary",
  "contactInfo.email": "person.email",
  "contactInfo.address1": "mobile.profileEdit.address1",
  "contactInfo.address2": "mobile.profileEdit.address2",
  "contactInfo.city": "mobile.profileEdit.city",
  "contactInfo.state": "mobile.profileEdit.state",
  "contactInfo.zip": "mobile.profileEdit.zip",
  "contactInfo.homePhone": "mobile.profileEdit.homePhone",
  "contactInfo.mobilePhone": "mobile.details.mobilePhone",
  "contactInfo.workPhone": "mobile.profileEdit.workPhone"
} satisfies Partial<Record<EditableField, string>>;

export type ProfileField = keyof typeof fieldLabelKeys;

export function readField(person: PersonInterface, key: ProfileField): string {
  if (key === "photo") return person.photo || "";
  if (key === "birthDate" || key === "anniversary") {
    const raw = person[key];
    if (!raw) return "";
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
  }
  const [section, field] = key.split(".");
  const value = section === "name"
    ? person.name?.[field as keyof PersonInterface["name"]]
    : person.contactInfo?.[field as keyof PersonInterface["contactInfo"]];
  return String(value ?? "");
}

export function writeField(person: PersonInterface, key: ProfileField, value: string): PersonInterface {
  if (key === "photo" || key === "birthDate" || key === "anniversary") return { ...person, [key]: value };
  const [section, field] = key.split(".");
  if (section === "name") return { ...person, name: { ...person.name, [field]: value } };
  return { ...person, contactInfo: { ...person.contactInfo, [field]: value } };
}
