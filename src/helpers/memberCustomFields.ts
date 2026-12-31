// The custom fields a church shows on a member's own profile (GET /membership/customfieldvalues/self).
export type CustomFieldChoice = string | { value: string; label?: string; text?: string };

export interface MemberCustomField {
  key: string;
  label: string;
  type: string;
  mode: "view" | "edit";
  choices?: CustomFieldChoice[];
  helperText?: string;
  placeholder?: string;
  required?: boolean;
  validation?: { min?: number; max?: number; minLength?: number; maxLength?: number; pattern?: string; message?: string };
}

export interface MemberCustomFields {
  fields: MemberCustomField[];
  /** Stored text by field key; a multi-select is a JSON list. */
  values: Record<string, string>;
}

/** What an input holds: text, a switch's true/false, or a multi-select's list. */
export type CustomFieldInputValue = string | boolean | string[];

const NUMBER_TYPES = ["number", "decimal", "currency", "rating"];
export const isNumberField = (field: MemberCustomField) => NUMBER_TYPES.includes(field.type);

export const choiceOptions = (field: MemberCustomField) => (field.choices || []).map((c) => (typeof c === "string" ? { value: c, label: c } : { value: c.value, label: c.label || c.text || c.value }));

const parseList = (text: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const isTrue = (text: string) => ["true", "1"].includes(text.toLowerCase());

/** The stored text as its input holds it. A choice the church has since removed is left out, since it can't be saved again. */
export const toInputValue = (field: MemberCustomField, stored = ""): CustomFieldInputValue => {
  const offered = (value: string) => choiceOptions(field).some((c) => c.value === value);
  switch (field.type) {
    case "boolean": return isTrue(stored);
    case "multiSelect": return parseList(stored).filter(offered);
    case "select": return offered(stored) ? stored : "";
    case "date": return stored.slice(0, 10);
    case "dateTime": return stored.slice(0, 16);
    default: return stored;
  }
};

/** The input's value as the Api takes it; an empty string clears the field. */
export const toRequestValue = (field: MemberCustomField, value: CustomFieldInputValue): string | number | boolean | string[] => {
  if (Array.isArray(value)) return value.length > 0 ? value : "";
  if (typeof value === "string" && isNumberField(field)) return value.trim() === "" ? "" : Number(value);
  return value;
};

export const isSameValue = (a: CustomFieldInputValue, b: CustomFieldInputValue) => JSON.stringify(a) === JSON.stringify(b);

/** The stored text as a person reads it; empty when there is nothing to show. */
export const displayValue = (field: MemberCustomField, stored: string | undefined, yes: string, no: string): string => {
  if (!stored) return "";
  const label = (value: string) => choiceOptions(field).find((c) => c.value === value)?.label || value;
  switch (field.type) {
    case "boolean": return isTrue(stored) ? yes : no;
    case "multiSelect": return parseList(stored).map(label).join(", ");
    case "select": return label(stored);
    case "date": return stored.slice(0, 10);
    case "dateTime": return stored.slice(0, 16).replace("T", " ");
    default: return stored;
  }
};

/**
 * Whether the Api would turn this value down. A request that goes to staff loses such a change without a message,
 * so it is caught before it is sent.
 */
export const isInvalidValue = (field: MemberCustomField, value: CustomFieldInputValue): boolean => {
  if (typeof value === "boolean") return false;
  const text = Array.isArray(value) ? value.join("") : value.trim();
  if (!text) return !!field.required;
  if (Array.isArray(value)) return false;
  const { min, max, minLength, maxLength, pattern } = field.validation || {};
  if (isNumberField(field)) {
    const n = Number(text);
    if (!Number.isFinite(n) || (["number", "rating"].includes(field.type) && !Number.isInteger(n))) return true;
    return (min !== undefined && n < min) || (max !== undefined && n > max);
  }
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+$/.test(text)) return true;
  if (field.type === "url" && !/^(https:\/\/|\/(?!\/))\S+$/i.test(text)) return true;
  if ((minLength !== undefined && value.length < minLength) || (maxLength !== undefined && value.length > maxLength)) return true;
  if (!pattern) return false;
  try {
    return !new RegExp(pattern).test(text);
  } catch {
    return false;
  }
};
