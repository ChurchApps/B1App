"use client";

import { useEffect, useRef, useState } from "react";
import { Container, Box, Button, ButtonGroup, Typography } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { YouVersionProvider, BibleReader } from "@youversion/platform-react-ui";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { BibleLink, highlightBibleVerses, parseBibleLink } from "@/helpers/bibleLink";

function ChapterNavigation({ chapter, onChapterChange }: { chapter: string; onChapterChange: (chapter: string) => void }) {
  const chapterNum = parseInt(chapter) || 1;

  const handlePrevious = () => {
    if (chapterNum > 1) onChapterChange(String(chapterNum - 1));
  };

  const handleNext = () => {
    onChapterChange(String(chapterNum + 1));
  };

  return (
    <Box sx={{ display: "flex", justifyContent: "center", gap: 2, mb: 2 }}>
      <ButtonGroup variant="outlined" size="large">
        <Button onClick={handlePrevious} disabled={chapterNum <= 1} startIcon={<ArrowBackIcon />} data-testid="bible-previous-chapter-button">
          {Locale.label("pageSlug.previousChapter")}
        </Button>
        <Button onClick={handleNext} endIcon={<ArrowForwardIcon />} data-testid="bible-next-chapter-button">
          {Locale.label("pageSlug.nextChapter")}
        </Button>
      </ButtonGroup>
    </Box>
  );
}

export function BiblePage() {
  const apiKey = process.env.NEXT_PUBLIC_YOUVERSION_API_KEY || "";
  const [chapter, setChapter] = useState("1");
  const [book, setBook] = useState("GEN");
  const [versionId, setVersionId] = useState(12);
  // The YouVersion reader throws without an app key and only runs in the browser; either way the page used to 500.
  const [mounted, setMounted] = useState(false);
  const [linked, setLinked] = useState<BibleLink | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A link can name the passage: /bible?book=REV&chapter=21&verse=5-7&version=59. Read on the client so the page stays cached.
    const link = parseBibleLink(new URLSearchParams(window.location.search));
    if (link.book) setBook(link.book);
    if (link.chapter) setChapter(link.chapter);
    if (link.versionId) setVersionId(link.versionId);
    if (link.verseStart) setLinked(link);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !linked?.verseStart || !contentRef.current) return;
    if ((linked.book && linked.book !== book) || (linked.chapter && linked.chapter !== chapter)) return;
    return highlightBibleVerses(contentRef.current, linked.verseStart, linked.verseEnd || linked.verseStart);
  }, [mounted, linked, book, chapter]);

  if (!apiKey) {
    return (
      <Container sx={{ textAlign: "center" }}>
        <h1>{Locale.label("pageSlug.bible", "Bible")}</h1>
        <Typography sx={{ mb: 2 }}>{Locale.label("pageSlug.bibleUnavailable")}</Typography>
        <Button variant="contained" href="https://www.bible.com" target="_blank" rel="noopener noreferrer">{Locale.label("pageSlug.openBibleCom")}</Button>
      </Container>
    );
  }

  return (
    <Container>
      <h1 style={{ textAlign: "center" }}>{Locale.label("pageSlug.bible", "Bible")}</h1>
      {mounted && <YouVersionProvider appKey={apiKey}>
        <div style={{ marginTop: "20px" }}>
          <BibleReader.Root versionId={versionId} onVersionChange={setVersionId} book={book} onBookChange={setBook} chapter={chapter} onChapterChange={setChapter}>
            <BibleReader.Toolbar border="bottom" />
            <ChapterNavigation chapter={chapter} onChapterChange={setChapter} />
            <Box ref={contentRef} sx={{ maxHeight: "calc(100vh - 350px)", overflowY: "auto", padding: "20px", border: "1px solid #e0e0e0", borderRadius: "4px", "& .b1-verse-link": { backgroundColor: "rgba(255, 213, 79, 0.35)", borderRadius: "2px" } }}>
              <BibleReader.Content />
            </Box>
          </BibleReader.Root>
        </div>
      </YouVersionProvider>}
    </Container>
  );
}
