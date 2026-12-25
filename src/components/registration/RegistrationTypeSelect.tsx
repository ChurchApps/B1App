import { MenuItem, Select, type SelectProps } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { formatMoney, soldOut, type RegType } from "./registrationPricing";

interface Props extends Pick<SelectProps<string>, "fullWidth" | "size" | "sx"> {
  types: RegType[];
  currency?: string;
  value?: string;
  onChange: (id: string) => void;
  testId: string;
}

export function RegistrationTypeSelect({ types, currency, value, onChange, testId, ...layout }: Props) {
  return (
    <Select {...layout} displayEmpty value={value || ""} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
      <MenuItem value="" disabled>{Locale.label("registration.selectType")}</MenuItem>
      {types.map((type) => {
        const disabled = soldOut(type);
        const price = type.price != null && type.price > 0 ? ` (${formatMoney(type.price, currency)})` : "";
        const status = disabled ? ` - ${Locale.label("registration.soldOut")}` : "";
        return <MenuItem key={type.id} value={type.id} disabled={disabled}>{type.name}{price}{status}</MenuItem>;
      })}
    </Select>
  );
}
