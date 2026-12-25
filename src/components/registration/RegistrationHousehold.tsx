import { Box, Checkbox, FormControlLabel, Typography } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { RegistrationTypeSelect } from "./RegistrationTypeSelect";
import type { useEventRegistration } from "./useEventRegistration";

interface Props {
  registration: ReturnType<typeof useEventRegistration>;
  currency?: string;
  mobileColors?: { textSecondary: string };
}

export function RegistrationHousehold({ registration: reg, currency, mobileColors }: Props) {
  if (!reg.householdMembers.length) return null;
  const mobile = !!mobileColors;
  const label = (name: string, registered: boolean, id: string) => {
    if (!registered) return name;
    const style = mobile ? { sx: { fontSize: 13, color: mobileColors.textSecondary } } : { variant: "caption" as const, color: "text.secondary" };
    return <>{name} <Typography component="span" {...style} data-testid={`household-registered-${id}`}>· {Locale.label("registration.alreadyRegistered")}</Typography></>;
  };

  return (
    <Box data-testid="household-members" sx={mobile ? { display: "flex", flexDirection: "column" } : { mb: 2 }}>
      {!mobile && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{Locale.label("registration.yourHousehold")}</Typography>}
      <FormControlLabel
        sx={mobile ? { minHeight: 44 } : undefined}
        control={<Checkbox checked disabled />}
        label={label(`${reg.primaryName} (${Locale.label("registration.you")})`, reg.selfAlreadyRegistered, "self")}
      />
      {reg.householdMembers.map((member) => {
        const { id, registered, memberIndex } = member;
        const checked = memberIndex !== undefined;
        return (
          <Box key={id} sx={mobile ? undefined : { display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <FormControlLabel
              sx={mobile ? { minHeight: 44 } : { flex: 1, minWidth: 180 }}
              disabled={registered}
              control={<Checkbox checked={checked} onChange={() => reg.toggleHouseholdMember(member)} data-testid={`household-member-${id}`} />}
              label={label(`${member.firstName} ${member.lastName}`.trim(), registered, id)}
            />
            {checked && reg.hasTypes && (
              <RegistrationTypeSelect
                fullWidth={mobile}
                size="small"
                sx={mobile ? { mb: 1 } : { minWidth: 160 }}
                types={reg.types}
                currency={currency}
                value={reg.members[memberIndex].registrationTypeId}
                onChange={(value) => reg.updateMember(memberIndex, "registrationTypeId", value)}
                testId={`household-type-${id}`}
              />
            )}
          </Box>
        );
      })}
    </Box>
  );
}
