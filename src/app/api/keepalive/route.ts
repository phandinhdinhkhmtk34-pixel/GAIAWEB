import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { streamStatus } from "@/lib/stream";
import { emailEnabled } from "@/lib/email";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

/**
 * Daily light query (Vercel Cron, see vercel.json) so the Supabase free project never counts as inactive
 * and gets paused. Reads one public row. Also reports, as plain on/off, whether video storage (Cloudflare Stream)
 * and email are set up — never any key.
 */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, reason: "not configured" });
  const db = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  const [{ error }, stream] = await Promise.all([db.from("categories").select("slug").limit(1), streamStatus()]);
  return NextResponse.json({ ok: !error, stream, email: emailEnabled, at: new Date().toISOString() }, { status: error ? 503 : 200 });
}
