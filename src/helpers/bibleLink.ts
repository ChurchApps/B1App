// A link to /bible or /mobile/bible can name the passage to open:
// ?book=REV&chapter=21&verse=5-7&version=59 (ChurchAppsSupport#1807).

export interface BibleLink {
  book?: string;
  chapter?: string;
  versionId?: number;
  verseStart?: number;
  verseEnd?: number;
}

interface ParamSource { get(name: string): string | null }

const BOOK = /^[1-3A-Z][A-Z]{2}$/;
const CHAPTER = /^[1-9]\d{0,2}$/;
const VERSION = /^[1-9]\d{0,5}$/;
const VERSE = /^(\d{1,3})(?:-(\d{1,3}))?$/;
const MAX_RANGE = 200;
const WAIT_MS = 8000;
export const VERSE_LINK_CLASS = "b1-verse-link";

export function parseBibleLink(params: ParamSource | null | undefined): BibleLink {
  const result: BibleLink = {};
  if (!params) return result;
  const read = (name: string) => (params.get(name) || "").trim();

  const book = read("book").toUpperCase();
  if (BOOK.test(book)) result.book = book;
  const chapter = read("chapter");
  if (CHAPTER.test(chapter)) result.chapter = chapter;
  else if (result.book) result.chapter = "1";
  const version = read("version");
  if (VERSION.test(version)) result.versionId = parseInt(version, 10);

  const verse = VERSE.exec(read("verse"));
  if (verse && (result.book || result.chapter)) {
    const start = parseInt(verse[1], 10);
    const end = verse[2] ? parseInt(verse[2], 10) : start;
    if (start >= 1) {
      result.verseStart = start;
      result.verseEnd = end >= start ? end : start;
    }
  }
  return result;
}

// Scrolls to the first verse and tints the range once the reader has rendered it. The reader has no
// verse prop, but marks each verse as .yv-v[v="N"]. Returns a cleanup that removes the tint.
export function highlightBibleVerses(container: HTMLElement, start: number, end: number): () => void {
  const last = Math.min(end, start + MAX_RANGE - 1);
  const tinted: Element[] = [];
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stopWatching = () => {
    observer?.disconnect();
    observer = null;
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const apply = () => {
    const first = container.querySelector(`.yv-v[v="${start}"]`);
    if (!first) return false;
    for (let n = start; n <= last; n++) {
      container.querySelectorAll(`.yv-v[v="${n}"]`).forEach((el) => {
        el.classList.add(VERSE_LINK_CLASS);
        tinted.push(el);
      });
    }
    (first as HTMLElement).scrollIntoView?.({ block: "center" });
    return true;
  };

  if (!apply()) {
    const Observer = container.ownerDocument?.defaultView?.MutationObserver;
    if (Observer) {
      observer = new Observer(() => { if (apply()) stopWatching(); });
      observer.observe(container, { childList: true, subtree: true });
      timer = setTimeout(stopWatching, WAIT_MS);
    }
  }

  return () => {
    stopWatching();
    tinted.forEach((el) => el.classList.remove(VERSE_LINK_CLASS));
    tinted.length = 0;
  };
}
