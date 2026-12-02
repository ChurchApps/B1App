import { NextRequest, NextResponse } from "next/server";
import { PodcastDownloadError, prepareSermonDownload } from "@/helpers/podcastDownload";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = Promise<{ churchId: string; sermonId: string }>;

// One-click sermon audio download for the public sermon page, the mobile sermon screen and the podcast element.
export async function GET(_req: NextRequest, { params }: { params: Params }) {
  const { churchId, sermonId } = await params;
  try {
    const result = await prepareSermonDownload(churchId, sermonId);
    if ("redirect" in result) return new Response(null, { status: 302, headers: { Location: result.redirect, "Cache-Control": "private, no-store" } });
    return new Response(result.body, { status: 200, headers: result.headers });
  } catch (e) {
    if (e instanceof PodcastDownloadError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "Unable to download this sermon" }, { status: 502 });
  }
}
