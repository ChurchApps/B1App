import type { ChurchInterface } from "@churchapps/helpers";

export function postalAddress(church: ChurchInterface) {
  if (!church.address1) return undefined;
  return {
    "@type": "PostalAddress",
    streetAddress: church.address2 ? church.address1 + ", " + church.address2 : church.address1,
    addressLocality: church.city,
    addressRegion: church.state,
    postalCode: church.zip,
    addressCountry: church.country
  };
}

export function isoDate(value?: string | Date) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function jsonLdScript(data: object) {
  if (Array.isArray(data) && data.length === 0) return null;
  const payload = Array.isArray(data) && data.length === 1 ? data[0] : data;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(payload).replace(/</g, "\\u003c") }} />;
}
