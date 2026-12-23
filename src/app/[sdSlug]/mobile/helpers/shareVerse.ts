import type { DailyVerse } from "./dailyVerses";

// Share and download for any day's Verse of the Day, used by the app page, its past-day sheet and the website page.
export type ShareResult = "shared" | "copied" | "downloaded" | "failed" | "cancelled";

const isAbort = (e: unknown) => (e as Error)?.name === "AbortError";

export const verseShareText = (verse: DailyVerse | null, title = "Verse of the Day") => (verse?.text ? `"${verse.text}" — ${verse.reference}` : verse?.reference || title);

export const verseImageUrl = (day: number, shape: string) => `https://votd.org/v1/${day}/${shape}.jpg`;

// votd.org sends no CORS header, so the picture comes from the same-origin proxy.
const fetchVerseImage = async (day: number, shape: string, name: string) => {
  const res = await fetch(`/mobile/votd-image/${day}/${shape}`);
  if (!res.ok) throw new Error("Image unavailable");
  const blob = await res.blob();
  return new File([blob], name, { type: "image/jpeg" });
};

const BRAND_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// ChurchAppsSupport#1782: draws the church name in a soft dark band along the bottom of the picture.
// Any failure returns the original file, so branding never makes a share fail.
export const brandVerseImage = async (file: File, churchName?: string): Promise<File> => {
  const name = (churchName || "").trim();
  if (!name) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close?.();

    const bandHeight = Math.round(height * 0.14);
    const gradient = ctx.createLinearGradient(0, height - bandHeight, 0, height);
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, height - bandHeight, width, bandHeight);

    const maxWidth = width * 0.9;
    const minSize = 18;
    let size = Math.max(minSize, Math.round(width * 0.032));
    const setFont = () => { ctx.font = `bold ${size}px ${BRAND_FONT}`; };
    setFont();
    while (size > minSize && ctx.measureText(name).width > maxWidth) { size -= 1; setFont(); }
    let text = name;
    if (ctx.measureText(text).width > maxWidth) {
      while (text.length > 1 && ctx.measureText(text + "…").width > maxWidth) text = text.slice(0, -1);
      text = text.trimEnd() + "…";
    }
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = Math.round(size / 4);
    ctx.fillText(text, width / 2, height - Math.max(12, Math.round(size * 0.9)));

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) return file;
    return new File([blob], file.name, { type: "image/jpeg" });
  } catch {
    return file;
  }
};

const saveFile = (file: File) => {
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
};

export const shareVerseText = async (verse: DailyVerse | null, day: number, shape: string, title = "Verse of the Day"): Promise<ShareResult> => {
  const text = verseShareText(verse, title);
  const url = verseImageUrl(day, shape);
  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title, text, url });
      return "shared";
    }
  } catch (e) {
    if (isAbort(e)) return "cancelled";
  }
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      return "copied";
    }
  } catch {
    // fall through
  }
  return "failed";
};

// Shares the picture as a file; downloads it where file sharing isn't supported.
export const shareVerseImage = async (verse: DailyVerse | null, day: number, shape: string, churchName?: string, title?: string): Promise<ShareResult> => {
  try {
    const file = await brandVerseImage(await fetchVerseImage(day, shape, "verse-of-the-day.jpg"), churchName);
    const nav = navigator;
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({ files: [file], text: verseShareText(verse, title) });
      return "shared";
    }
    saveFile(file);
    return "downloaded";
  } catch (e) {
    return isAbort(e) ? "cancelled" : "failed";
  }
};

export const downloadVerseImage = async (day: number, shape: string, churchName?: string): Promise<ShareResult> => {
  try {
    saveFile(await brandVerseImage(await fetchVerseImage(day, shape, `votd-${day}.jpg`), churchName));
    return "downloaded";
  } catch {
    return "failed";
  }
};

// Every day from January 1 of this year through yesterday, newest first. Only this year: the catalog is indexed by day of year.
export const pastDatesThisYear = (now: Date = new Date()) => {
  const dates: Date[] = [];
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  while (d.getFullYear() === now.getFullYear()) {
    dates.push(new Date(d));
    d.setDate(d.getDate() - 1);
  }
  return dates;
};

// Groups newest-first dates under their month.
export const groupByMonth = <T extends { date: Date }>(entries: T[]) => {
  const groups: { key: string; month: Date; entries: T[] }[] = [];
  for (const entry of entries) {
    const key = `${entry.date.getFullYear()}-${entry.date.getMonth()}`;
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, month: new Date(entry.date.getFullYear(), entry.date.getMonth(), 1), entries: [] };
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
};
