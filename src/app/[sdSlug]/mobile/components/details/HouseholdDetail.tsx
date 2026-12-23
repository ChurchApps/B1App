"use client";

import React from "react";
import { Box } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { householdAddresses, type DirectoryHousehold } from "@/helpers/directoryHouseholds";
import { PageHead, PersonAvatar, Plate, PlateSection, Row, TextLink } from "../kit";
import { householdRoleLabel } from "@/helpers/valueLabels";

export const HouseholdDetail = ({ household }: { household: DirectoryHousehold }) => {
  const addresses = householdAddresses(household.members);
  const unknown = Locale.label("mobile.components.unknown");

  return (
    <>
      <PageHead title={household.name || unknown} />
      <Plate>
        {addresses.length > 0 && (
          <PlateSection title={Locale.label("mobile.details.address")}>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "12px" }}>
              {addresses.map((a) => (
                <Box key={a.lines.join("|")}>
                  {addresses.length > 1 && <Box sx={{ fontSize: 13.5 }}>{a.people.map((p) => p.name?.display).filter(Boolean).join(", ")}</Box>}
                  <TextLink href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.lines.join(", "))}`} sx={{ fontWeight: 400, fontSize: 15, whiteSpace: "pre-line" }}>
                    {a.lines.join("\n")}
                  </TextLink>
                </Box>
              ))}
            </Box>
          </PlateSection>
        )}
        <PlateSection title={Locale.label("mobile.details.householdMembers")}>
          {household.members.map((m) => {
            const contact = m.contactInfo || {};
            const phones = Array.from(new Set([contact.mobilePhone, contact.homePhone].filter((p): p is string => !!p)));
            return (
              <Box key={m.id} data-testid={`household-member-${m.id}`}>
                <Row
                  href={`/mobile/community/${m.id}`}
                  leading={<PersonAvatar person={m} />}
                  title={m.name?.display || unknown}
                  subtitle={householdRoleLabel(m.householdRole) || undefined}
                  chevron
                />
                {(phones.length > 0 || contact.email) && (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", pl: "52px", pb: "12px" }}>
                    {phones.map((p) => <TextLink key={p} href={`tel:${p}`}>{p}</TextLink>)}
                    {contact.email && <TextLink href={`mailto:${contact.email}`} sx={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{contact.email}</TextLink>}
                  </Box>
                )}
              </Box>
            );
          })}
        </PlateSection>
      </Plate>
    </>
  );
};
