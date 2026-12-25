import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { jsonLdScript, postalAddress } from "./jsonLd";

export function ChurchJsonLd({ config }: { config: ConfigurationInterface }) {
  const { church, appearance } = config;
  if (!church?.name) return null;

  return jsonLdScript({
    "@context": "https://schema.org",
    "@type": "Church",
    name: church.name,
    url: "https://" + (church.subDomain || config.keyName) + ".b1.church",
    logo: appearance?.logoLight || appearance?.logoDark || undefined,
    address: postalAddress(church)
  });
}
