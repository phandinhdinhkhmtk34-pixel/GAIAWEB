import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

/**
 * Daily light query (Vercel Cron, see vercel.json) so the Supabase free project never counts as inactive
 * and gets paused. Reads one public row; returns only ok/false.
 */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, reason: "not configured" });
  const db = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  const { error } = await db.from("categories").select("slug").limit(1);
  return NextResponse.json({ ok: !error, at: new Date().toISOString() }, { status: error ? 503 : 200 });
}
