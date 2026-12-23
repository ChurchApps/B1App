import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { allowRevalidate } from "@/helpers/revalidateLimit";

export async function POST(req: Request, { params }: { params: Promise<{ sdSlug: string }> }) {
  const { sdSlug } = await params;
  const caller = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!allowRevalidate(caller + "|" + sdSlug)) return NextResponse.json({ revalidated: false }, { status: 429 });
  // expire: 0 rebuilds on the next visit. A named profile would serve the old page once more, to the editor who just saved.
  revalidateTag(sdSlug, { expire: 0 });
  return NextResponse.json({ revalidated: true });
}
