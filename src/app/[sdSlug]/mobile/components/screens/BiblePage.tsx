"use client";

import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Box, Button } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { mobileTheme } from "../mobileTheme";
import { PageHead, Plate, PlateSection, QuietEmpty } from "../kit";
import { useMobileThemeMode } from "../MobileThemeProvider";
import { BibleLink, highlightBibleVerses, parseBibleLink } from "@/helpers/bibleLink";

const STORAGE_KEY = "b1.mobile.bible.selection";

type Selection = {
  book: string;
  chapter: string;
  versionId: number;
};

const DEFAULT_SELECTION: Selection = {
  book: "GEN",
  chapter: "1",
  versionId: 111
};

const loadSelection = (): Selection => {
  if (typeof window === "undefined") return DEFAULT_SELECTION;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SELECTION;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.book === "string" &&
      typeof parsed?.chapter === "string" &&
      typeof parsed?.versionId === "number"
    ) {
      return parsed as Selection;
    }
  } catch {

  }
  return DEFAULT_SELECTION;
};

const saveSelection = (sel: Selection) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sel));
  } catch {

  }
};

type YouVersionModule = Pick<typeof import("@youversion/platform-react-ui"), "YouVersionProvider" | "BibleReader">;

class BibleErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {

    if (process.env.NODE_ENV !== "production") {

      console.warn("[BiblePage] YouVersion reader crashed:", error);
    }
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const FallbackCard = () => (
  <PlateSection>
    <QuietEmpty sx={{ mb: "16px" }}>{Locale.label("mobile.bible.unavailable")}</QuietEmpty>
    <Box sx={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
      <Button variant="contained" href="https://www.bible.com" target="_blank" rel="noopener noreferrer">
        {Locale.label("mobile.bible.openBibleCom")}
      </Button>
      <Button variant="outlined" href="https://biblia.com" target="_blank" rel="noopener noreferrer">
        {Locale.label("mobile.bible.openBiblia")}
      </Button>
    </Box>
  </PlateSection>
);

export const BiblePage = () => {
  const [isClient, setIsClient] = useState(false);
  const [selection, setSelection] = useState<Selection>(DEFAULT_SELECTION);
  const [yv, setYv] = useState<YouVersionModule | null>(null);
  const { mode } = useMobileThemeMode();
  const searchParams = useSearchParams();
  const [linked, setLinked] = useState<BibleLink | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      // A link (?book=REV&chapter=21&verse=5-7&version=59) wins over the saved passage and becomes the last-read one.
      const link = parseBibleLink(searchParams);
      const saved = loadSelection();
      setSelection({
        book: link.book || saved.book,
        chapter: link.chapter || saved.chapter,
        versionId: link.versionId || saved.versionId
      });
      if (link.verseStart) setLinked(link);
      setIsClient(true);

      try {
        const mod = await import("@youversion/platform-react-ui");
        if (!mod?.YouVersionProvider || !mod?.BibleReader) {
          throw new Error(`Missing exports from @youversion/platform-react-ui: ${Object.keys(mod || {}).join(", ")}`);
        }

        if (!cancelled) {
          setYv({ YouVersionProvider: mod.YouVersionProvider, BibleReader: mod.BibleReader });
        }
      } catch (error) {
        if (!cancelled) {
          setYv(null);
        }
        console.error("[BiblePage] Failed to load @youversion/platform-react-ui:", error);
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isClient) saveSelection(selection);
  }, [isClient, selection]);

  useEffect(() => {
    if (!yv || !linked?.verseStart || !contentRef.current) return;
    if ((linked.book && linked.book !== selection.book) || (linked.chapter && linked.chapter !== selection.chapter)) return;
    return highlightBibleVerses(contentRef.current, linked.verseStart, linked.verseEnd || linked.verseStart);
  }, [yv, linked, selection.book, selection.chapter]);

  const apiKey = process.env.NEXT_PUBLIC_YOUVERSION_API_KEY || "";

  return (
    <Box>
      <PageHead title={Locale.label("mobile.screenTitles.bible")} sx={{ pb: { xs: "12px", md: "16px" } }} />
      <Plate sx={{ overflow: "hidden", display: "flex", flexDirection: "column", minHeight: { xs: "calc(100dvh - 220px)", md: "calc(100dvh - 200px)" } }}>
        {!isClient && <PlateSection><QuietEmpty>{Locale.label("mobile.bible.loading")}</QuietEmpty></PlateSection>}

        {/* Without an app key the reader throws, so go straight to the fallback. */}
        {isClient && (!yv || !apiKey) && <FallbackCard />}

        {isClient && yv && apiKey && (
          <BibleErrorBoundary fallback={<FallbackCard />}>
            <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <yv.YouVersionProvider appKey={apiKey} theme={mode}>
                <yv.BibleReader.Root
                  versionId={selection.versionId}
                  onVersionChange={(v: number) =>
                    setSelection((s) => ({ ...s, versionId: v }))
                  }
                  book={selection.book}
                  onBookChange={(b: string) =>
                    setSelection((s) => ({ ...s, book: b, chapter: "1" }))
                  }
                  chapter={selection.chapter}
                  onChapterChange={(c: string) =>
                    setSelection((s) => ({ ...s, chapter: c }))
                  }
                >
                  <yv.BibleReader.Toolbar border="bottom" />
                  <Box ref={contentRef} sx={{
                    flex: 1,
                    overflowY: "auto",
                    p: `${mobileTheme.spacing.md}px`,
                    "& .b1-verse-link": { backgroundColor: "rgba(255, 193, 7, 0.3)", borderRadius: "2px" }
                  }}>
                    <yv.BibleReader.Content />
                  </Box>
                </yv.BibleReader.Root>
              </yv.YouVersionProvider>
            </Box>
          </BibleErrorBoundary>
        )}
      </Plate>
    </Box>
  );
};
