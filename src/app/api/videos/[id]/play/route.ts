import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { isStreamPath, streamPlayback } from "@/lib/stream";

/** Playback links last one hour; the player asks again if a link expires mid-session. */
const LINK_SECONDS = 60 * 60;

/**
 * Issues a short-lived playback URL, but only after the server has checked, for this request,
 * that the viewer may watch (paid plan, viewing granted by an admin, or admin). Never cached.
 * Also returns the watermark text shown over the video (who is watching).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "signin" }, { status: 401 });
  if (!hasServiceRole) return NextResponse.json({ error: "setup" }, { status: 503 });

  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("can_watch", { p_user: viewer.id });
  if (!allowed) return NextResponse.json({ error: "locked" }, { status: 403 });

  const db = createAdminClient();
  const { data: video } = await db.from("videos").select("storage_path, state").eq("id", id).maybeSingle();
  // Drafts are only playable by admins (preview before publishing).
  if (!video || !video.storage_path || (video.state !== "published" && !viewer.adminRole)) {
    return NextResponse.json({ error: "notfound" }, { status: 404 });
  }
  const noStore = { "Cache-Control": "private, no-store" };
  const mark = [viewer.email, viewer.org.kind === "company" ? viewer.org.name : ""].filter(Boolean).join(" · ");

  if (isStreamPath(video.storage_path)) {
    const r = await streamPlayback(video.storage_path, LINK_SECONDS);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.error === "processing" ? 409 : 500, headers: noStore });
    return NextResponse.json({ url: r.url, hls: true, mark }, { headers: noStore });
  }

  const { data: signed, error } = await db.storage.from("videos").createSignedUrl(video.storage_path, LINK_SECONDS);
  if (error || !signed) return NextResponse.json({ error: "generic" }, { status: 500 });
  return NextResponse.json({ url: signed.signedUrl, hls: false, mark }, { headers: noStore });
}
