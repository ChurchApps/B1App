import React from "react";
import { Checkbox, FormControl, FormControlLabel, FormHelperText, ListItemText, MenuItem, Switch, TextField } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { choiceOptions, isInvalidValue, isNumberField, type CustomFieldInputValue, type MemberCustomField } from "@/helpers/memberCustomFields";

interface Props {
  field: MemberCustomField;
  value: CustomFieldInputValue;
  /** The member has changed this field, so a value that can't be saved is pointed out. */
  changed: boolean;
  onChange: (value: CustomFieldInputValue) => void;
}

const TEXT_INPUTS: Record<string, { type: string; inputMode: "email" | "tel" | "url" }> = {
  email: { type: "email", inputMode: "email" },
  phone: { type: "tel", inputMode: "tel" },
  url: { type: "url", inputMode: "url" }
};

export const ProfileCustomFieldInput = ({ field, value, changed, onChange }: Props) => {
  const invalid = changed && isInvalidValue(field, value);
  const problem = field.validation?.message || Locale.label(field.type === "url" ? "mobile.profileEdit.linkMustBeHttps" : "mobile.profileEdit.checkValue");
  const helperText = invalid ? problem : field.helperText;
  const testId = `profile-custom-${field.key}`;

  if (field.type === "boolean") {
    return (
      <FormControl>
        <FormControlLabel
          control={<Switch checked={value === true} onChange={(e) => onChange(e.target.checked)} slotProps={{ input: { "data-testid": testId } as React.InputHTMLAttributes<HTMLInputElement> }} />}
          label={field.label}
        />
        {helperText && <FormHelperText>{helperText}</FormHelperText>}
      </FormControl>
    );
  }

  const common = { label: field.label, required: field.required, error: invalid, helperText, fullWidth: true };

  if (field.type === "select" || field.type === "multiSelect") {
    const options = choiceOptions(field);
    const selected = Array.isArray(value) ? value : [];
    const multiple = field.type === "multiSelect";
    return (
      <TextField
        {...common}
        select
        value={value}
        onChange={(e) => onChange(e.target.value as string | string[])}
        slotProps={{
          select: {
            multiple,
            SelectDisplayProps: { "data-testid": testId } as React.HTMLAttributes<HTMLDivElement>,
            ...(multiple ? { renderValue: () => options.filter((o) => selected.includes(o.value)).map((o) => o.label).join(", ") } : {})
          }
        }}
      >
        {!multiple && <MenuItem value="">—</MenuItem>}
        {options.map((o) => (
          <MenuItem key={o.value} value={o.value}>
            {multiple ? <><Checkbox checked={selected.includes(o.value)} sx={{ py: 0 }} /><ListItemText primary={o.label} /></> : o.label}
          </MenuItem>
        ))}
      </TextField>
    );
  }

  const { min, max } = field.validation || {};
  const isDate = field.type === "date" || field.type === "dateTime";
  const number = isNumberField(field) ? { min, max, step: ["number", "rating"].includes(field.type) ? 1 : "any", inputMode: "decimal" as const } : {};
  const type = isNumberField(field) ? "number" : field.type === "date" ? "date" : field.type === "dateTime" ? "datetime-local" : TEXT_INPUTS[field.type]?.type || "text";
  return (
    <TextField
      {...common}
      type={type}
      value={value}
      placeholder={field.placeholder}
      multiline={field.type === "textarea"}
      minRows={field.type === "textarea" ? 3 : undefined}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        inputLabel: isDate ? { shrink: true } : undefined,
        htmlInput: { "data-testid": testId, inputMode: TEXT_INPUTS[field.type]?.inputMode, ...number }
      }}
    />
  );
};
