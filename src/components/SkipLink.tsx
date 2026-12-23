"use client";

import { useEffect, useState } from "react";
import { Locale } from "@churchapps/apphelper";

export const LABELS_CHANGED = "b1-labels-changed";

// Sits before ClientLayout so it is the first stop for the keyboard; ClientLayout says when other-language labels are in.
export function SkipLink() {
  const [text, setText] = useState("Skip to content");
  useEffect(() => {
    const update = () => setText(Locale.label("header.skipToContent", "Skip to content"));
    window.addEventListener(LABELS_CHANGED, update);
    return () => window.removeEventListener(LABELS_CHANGED, update);
  }, []);
  return <a href="#main-content" className="skipLink">{text}</a>;
}
