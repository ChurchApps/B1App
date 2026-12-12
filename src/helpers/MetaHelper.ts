import type { AppearanceInterface } from "@churchapps/apphelper";
import type { Metadata } from "next";

export class MetaHelper {
  static getMetaData = (title?: string, description?: string, ogDescription?: string, appearance?: AppearanceInterface): Metadata => {
    if (!title) title = "B1.church - Free Church Websites and Mobile Apps";
    // Church pages without their own description describe themselves by title, never with B1.church product copy.
    if (!description) description = title;
    const ogImage = appearance?.ogImage || "https://content.churchapps.org/40/settings/ogImage.png?dt=1717512299395";
    if (!ogDescription) ogDescription = description;

    const metadata: Metadata = {
      title,
      description,
      openGraph: {
        type: "website",
        title,
        description: ogDescription,
        images: [{ url: ogImage, width: 1200, height: 630 }]
      }
    };

    // The 16x16 copy is made in the admin's browser and can be missing; fall back to the 400x400.
    const favicon = appearance?.favicon_16x16 || appearance?.favicon_400x400;
    if (favicon) {
      metadata.icons = {
        icon: favicon,
        shortcut: favicon,
        apple: appearance?.favicon_400x400 || favicon
      };
    }

    return metadata;
  };
}
