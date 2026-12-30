"use client";

import { useEffect } from "react";

// The member app shows website pages in a frame, and many sites refuse to load in one. So while the page is framed,
// links to another site open in a new tab. Set in the capture phase, before next/link handles the click.
export function FramedLinkGuard() {
  useEffect(() => {
    if (window.self === window.top) return;
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as Element | null)?.closest?.("a[href]");
      // mailto:, tel: and downloads never replace the framed page.
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || !/^https?:$/.test(anchor.protocol)) return;
      if (anchor.origin === window.location.origin) return;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
