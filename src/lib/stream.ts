import "server-only";
import { createSign } from "node:crypto";

/**
 * Cloudflare Stream: video storage with protected playback (signed links that expire, no download link).
 * Turned on by two Vercel environment variables, set by the site owner:
 *   CF_ACCOUNT_ID     — the Cloudflare account ID
 *   CF_STREAM_TOKEN   — an API token with "Stream: Edit" permission
 * Optional, for many viewers a day (links are then signed here instead of asking Cloudflare each time):
 *   CF_STREAM_KEY_ID, CF_STREAM_KEY_PEM — a Stream signing key (id + base64 "pem" from the Stream keys API)
 *
 * A video stored on Stream is kept in videos.storage_path as "cf:<uid>". Older uploads stay in Supabase Storage.
 */

const ACCOUNT = process.env.CF_ACCOUNT_ID ?? "";
const TOKEN = process.env.CF_STREAM_TOKEN ?? "";
const KEY_ID = process.env.CF_STREAM_KEY_ID ?? "";
const KEY_PEM = process.env.CF_STREAM_KEY_PEM ?? "";

export const streamEnabled = Boolean(ACCOUNT && TOKEN);

export const STREAM_PREFIX = "cf:";
const UID = /^[0-9a-f]{32}$/;
export const isStreamPath = (p: string | null | undefined): boolean => Boolean(p?.startsWith(STREAM_PREFIX) && UID.test(p.slice(3)));
export const streamUid = (p: string) => p.slice(STREAM_PREFIX.length);

/** Largest file accepted by a one-step browser upload to Stream. */
export const STREAM_MAX_BYTES = 200 * 1024 * 1024;

async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/stream${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => null)) as { success?: boolean; result?: T } | null;
    if (!res.ok || !body?.success) {
      console.error("[stream]", path, res.status);
      return null;
    }
    return body.result ?? null;
  } catch (e) {
    console.error("[stream]", path, e);
    return null;
  }
}

/** A one-time upload address for the browser. Videos require signed links from the start. */
export async function createStreamUpload(name: string) {
  const r = await api<{ uploadURL: string; uid: string }>("/direct_upload", {
    method: "POST",
    body: JSON.stringify({ maxDurationSeconds: 3600, requireSignedURLs: true, meta: { name } }),
  });
  return r && UID.test(r.uid) ? { uploadURL: r.uploadURL, path: `${STREAM_PREFIX}${r.uid}` } : null;
}

interface StreamVideo {
  uid: string;
  readyToStream: boolean;
  status?: { state?: string };
  playback?: { hls?: string };
}

export async function streamVideo(uid: string) {
  return api<StreamVideo>(`/${uid}`);
}

/** True once the browser has finished sending the file (encoding may still be running). */
export async function streamUploaded(path: string) {
  if (!isStreamPath(path)) return false;
  const v = await streamVideo(streamUid(path));
  return Boolean(v && v.status?.state !== "pendingupload");
}

export async function deleteStreamVideo(path: string) {
  if (!isStreamPath(path)) return;
  await api(`/${streamUid(path)}`, { method: "DELETE" });
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** A playback token valid for `seconds`. */
async function playbackToken(uid: string, seconds: number) {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  if (KEY_ID && KEY_PEM) {
    const head = b64url(JSON.stringify({ alg: "RS256", kid: KEY_ID }));
    const body = b64url(JSON.stringify({ sub: uid, kid: KEY_ID, exp, downloadable: false }));
    const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(Buffer.from(KEY_PEM, "base64").toString("utf8"));
    return `${head}.${body}.${b64url(sig)}`;
  }
  const r = await api<{ token: string }>(`/${uid}/token`, { method: "POST", body: JSON.stringify({ exp, downloadable: false }) });
  return r?.token ?? null;
}

/**
 * A short-lived HLS address for one video, or why there is none:
 * "processing" while Cloudflare is still encoding, "generic" on any other problem.
 */
export async function streamPlayback(path: string, seconds: number): Promise<{ url: string } | { error: "processing" | "generic" }> {
  const uid = streamUid(path);
  const v = await streamVideo(uid);
  if (!v) return { error: "generic" };
  if (!v.readyToStream) return { error: "processing" };
  const token = await playbackToken(uid, seconds);
  if (!token || !v.playback?.hls) return { error: "generic" };
  // The public address has the video id where the signed token must go.
  return { url: v.playback.hls.replace(`/${uid}/`, `/${token}/`) };
}

/** For the health check: "off" (not set up), "ok" (token works), "error" (set up but Cloudflare refused). */
export async function streamStatus(): Promise<"off" | "ok" | "error"> {
  if (!streamEnabled) return "off";
  return (await api<unknown[]>("?limit=1")) ? "ok" : "error";
}
