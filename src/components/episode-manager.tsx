"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, ChevronDown, EyeOff, Loader2, Pencil, Plus, Minus, Trash2, Upload, X } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import {
  changeEpisodeCountAction,
  createVideoUploadAction,
  deleteUnassignedVideosAction,
  renameChapterAction,
  saveEpisodeAction,
  setVideoStateAction,
  type AdminActionState,
} from "@/lib/admin-actions";
import { ERR, DeleteVideo, captureFrame, uploadThumbnail, type LiveAdmin } from "./admin-live";

type Video = LiveAdmin["videos"][number];
type Chapter = LiveAdmin["categories"][number];
type Slot = { chapter: Chapter; chapterNo: number; episodeNo: number };

const LANGS = [
  { id: "ja", label: "日本語" },
  { id: "vi", label: "Tiếng Việt" },
  { id: "en", label: "English" },
] as const;

const field = "mt-1.5 w-full rounded-xl border border-navy-900/20 bg-white px-3.5 py-2.5 focus:border-navy-700 focus:outline-none";

/** Length of a local video file in seconds (0 when the browser cannot read it). */
async function videoSeconds(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.src = url;
    await new Promise<void>((ok, fail) => {
      v.onloadedmetadata = () => ok();
      v.onerror = () => fail(new Error("load"));
    });
    return Number.isFinite(v.duration) ? Math.round(v.duration) : 0;
  } catch {
    return 0;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Admin → 動画管理: every chapter shows fixed "第○話" slots; click one to upload or edit that episode. */
export function EpisodeManager({ live }: { live: LiveAdmin }) {
  const t = useTranslations("admin");
  const canEdit = live.role === "super" || live.role === "editor";
  const [slot, setSlot] = useState<Slot | null>(null);
  const placed = new Map(live.videos.filter((v) => v.episodeNo != null).map((v) => [`${v.categoryId}:${v.episodeNo}`, v]));
  const unplaced = live.videos.filter((v) => v.episodeNo == null);
  const characters = (live.site?.characters ?? []).map((c) => c.name).filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-navy-900/10 bg-white p-6">
        <h2 className="text-lg font-bold">{t("epTitle")}</h2>
        <p className="mt-1 text-sm text-navy-900/70">{t("epLead")}</p>
        <p className={clsx("mt-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold", live.streamOn ? "bg-leaf/10 text-leaf" : "bg-sky-100 text-navy-900/75")}>
          {live.streamOn ? t("storeStream") : t("storeSupabase")}
        </p>
        {!live.episodesReady && (
          <p role="alert" className="mt-4 flex gap-2 rounded-xl bg-sun-100 px-4 py-3 text-sm text-navy-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-sun-700" aria-hidden />
            {t("needsSqlLong")}
          </p>
        )}
      </div>

      {unplaced.length > 0 && <TestVideos count={unplaced.length} canDelete={live.role === "super"} ready={live.episodesReady} />}

      {live.categories.map((ch, i) => (
        <ChapterBlock
          key={ch.id}
          chapter={ch}
          chapterNo={i + 1}
          open={i === 0}
          canEdit={canEdit && live.episodesReady}
          slotVideo={(n) => placed.get(`${ch.id}:${n}`) ?? null}
          onOpen={(s) => setSlot(s)}
        />
      ))}

      {slot && (
        <EpisodeDialog
          key={`${slot.chapter.id}:${slot.episodeNo}:${placed.get(`${slot.chapter.id}:${slot.episodeNo}`)?.id ?? "new"}`}
          slot={slot}
          // Looked up on every render, so the dialog follows the saved state (published, deleted …) after a refresh.
          video={placed.get(`${slot.chapter.id}:${slot.episodeNo}`) ?? null}
          characters={characters}
          canEdit={canEdit}
          streamOn={live.streamOn}
          onClose={() => setSlot(null)}
        />
      )}
    </div>
  );
}

function TestVideos({ count, canDelete, ready }: { count: number; canDelete: boolean; ready: boolean }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [armed, setArmed] = useState(false);
  const [state, action, pending] = useActionState<AdminActionState, FormData>(deleteUnassignedVideosAction, undefined);
  return (
    <section className="rounded-2xl border border-seal/25 bg-seal/5 p-5">
      <h3 className="font-bold">{t("testVideosTitle")}</h3>
      <p className="mt-1 text-sm text-navy-900/75">{t("testVideosBody", { count })}</p>
      {canDelete && ready && (
        <form action={action} className="mt-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="locale" value={locale} />
          {!armed ? (
            <button type="button" onClick={() => setArmed(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-seal/40 bg-white px-4 text-sm font-semibold text-seal hover:bg-seal/5">
              <Trash2 size={16} aria-hidden />
              {t("testVideosDelete")}
            </button>
          ) : (
            <>
              <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-seal px-4 text-sm font-semibold text-white disabled:opacity-60">
                {pending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Trash2 size={16} aria-hidden />}
                {t("testVideosConfirm", { count })}
              </button>
              <button type="button" onClick={() => setArmed(false)} className="min-h-11 rounded-xl border border-navy-900/15 bg-white px-4 text-sm">{t("cancel")}</button>
            </>
          )}
          {state?.error && <p role="alert" className="text-sm text-seal">{t(ERR[state.error] ?? "errGeneric")}</p>}
        </form>
      )}
    </section>
  );
}

function ChapterBlock(props: {
  chapter: Chapter;
  chapterNo: number;
  open: boolean;
  canEdit: boolean;
  slotVideo: (n: number) => Video | null;
  onOpen: (s: Slot) => void;
}) {
  const { chapter, chapterNo, canEdit } = props;
  const t = useTranslations("admin");
  const locale = useLocale();
  const [renaming, setRenaming] = useState(false);
  const slots = Array.from({ length: chapter.episodeCount }, (_, i) => ({ n: i + 1, video: props.slotVideo(i + 1) }));
  const published = slots.filter((s) => s.video?.state === "published").length;
  const drafts = slots.filter((s) => s.video?.state === "draft").length;
  const lastEmpty = !slots[slots.length - 1]?.video;

  return (
    <details open={props.open} className="group rounded-2xl border border-navy-900/10 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-5 [&::-webkit-details-marker]:hidden">
        <ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        <span className="font-serif text-lg font-bold">
          {t("epChapter", { n: chapterNo })} {chapter.name}
        </span>
        <span className="ml-auto text-sm text-navy-900/70">{t("epCounts", { published, drafts, empty: chapter.episodeCount - published - drafts })}</span>
      </summary>

      <div className="border-t border-navy-900/8 p-5">
        {canEdit && (
          <div className="mb-4">
            {renaming ? (
              <RenameForm chapter={chapter} onDone={() => setRenaming(false)} />
            ) : (
              <button type="button" onClick={() => setRenaming(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-navy-900/15 px-3 text-sm hover:bg-sky-100">
                <Pencil size={14} aria-hidden />
                {t("epRename")}
              </button>
            )}
          </div>
        )}

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {slots.map(({ n, video }) => (
            <li key={n}>
              <button
                type="button"
                disabled={!video && !canEdit}
                onClick={() => props.onOpen({ chapter, chapterNo, episodeNo: n })}
                className={clsx(
                  "group/slot block w-full overflow-hidden rounded-xl border text-left transition-shadow hover:shadow-md disabled:cursor-default disabled:hover:shadow-none",
                  video ? "border-navy-900/12 bg-white" : "border-dashed border-navy-900/25 bg-sky-50/60",
                )}
              >
                <div className="relative aspect-video bg-navy-900/90">
                  {video?.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={video.thumbnailUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className={clsx("absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs", video ? "text-white/70" : "bg-sky-50 text-navy-700")}>
                      {!video && <Upload size={18} aria-hidden />}
                      {!video && t("epEmpty")}
                    </span>
                  )}
                  <span className="absolute top-1.5 left-1.5 rounded-md bg-navy-950/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">{t("epEpisode", { n })}</span>
                </div>
                <div className="p-2.5">
                  <p className={clsx("line-clamp-2 min-h-10 text-sm", video ? "font-semibold" : "text-navy-900/45")}>{video ? video.texts.ja?.title || video.title : t("epNoTitle")}</p>
                  {video && (
                    <span className={clsx("mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", video.state === "published" ? "bg-leaf/10 text-leaf" : "bg-sky-100 text-navy-700")}>
                      {video.state === "published" ? t("published") : t("draft")}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>

        {canEdit && (
          <div className="mt-4 flex flex-wrap gap-2">
            <form action={changeEpisodeCountAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="categoryId" value={chapter.id} />
              <input type="hidden" name="delta" value="1" />
              <button type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-navy-900/15 px-3 text-sm font-semibold hover:bg-sky-100">
                <Plus size={14} aria-hidden />
                {t("epAddSlot")}
              </button>
            </form>
            {lastEmpty && chapter.episodeCount > 1 && (
              <form action={changeEpisodeCountAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="categoryId" value={chapter.id} />
                <input type="hidden" name="delta" value="-1" />
                <button type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-navy-900/15 px-3 text-sm text-navy-900/75 hover:bg-sky-100">
                  <Minus size={14} aria-hidden />
                  {t("epRemoveSlot")}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

function RenameForm({ chapter, onDone }: { chapter: Chapter; onDone: () => void }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [state, action, pending] = useActionState<AdminActionState, FormData>(renameChapterAction, undefined);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="grid gap-3 rounded-xl bg-sky-50 p-4 sm:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="categoryId" value={chapter.id} />
      {LANGS.map((l) => (
        <div key={l.id}>
          <label htmlFor={`ch-${chapter.id}-${l.id}`} className="text-xs font-medium">
            {t("epChapterName")} ({l.label}){l.id === "ja" ? " *" : ""}
          </label>
          <input id={`ch-${chapter.id}-${l.id}`} name={`title_${l.id}`} defaultValue={chapter.names[l.id] ?? ""} required={l.id === "ja"} className={field} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <button type="submit" disabled={pending} className="btn-3d disabled:opacity-60">{t("save")}</button>
        <button type="button" onClick={onDone} className="min-h-11 rounded-xl border border-navy-900/15 bg-white px-4 text-sm">{t("cancel")}</button>
        {state?.error && <p role="alert" className="text-sm text-seal">{t(ERR[state.error] ?? "errGeneric")}</p>}
      </div>
    </form>
  );
}

function EpisodeDialog({
  slot,
  video,
  characters,
  canEdit,
  streamOn,
  onClose,
}: {
  slot: Slot;
  video: Video | null;
  characters: string[];
  canEdit: boolean;
  streamOn: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<"idle" | "uploading" | "saving">("idle");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const v = video;
  const heading = `${t("epChapter", { n: slot.chapterNo })} ${t("epEpisode", { n: slot.episodeNo })}`;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function submit(publish: "1" | "0" | "keep") {
    const form = formRef.current!;
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const file = fd.get("file");
    const hasFile = file instanceof File && file.size > 0;
    if (!v && !hasFile) return setMsg({ ok: false, text: t("videoMissingFile") });
    setMsg(null);
    if (hasFile) {
      setBusy("uploading");
      const ticket = await createVideoUploadAction({ type: file.type, size: file.size, name: file.name });
      if ("error" in ticket) {
        setBusy("idle");
        return setMsg({ ok: false, text: t(ERR[ticket.error ?? ""] ?? "errGeneric") });
      }
      let uploaded = false;
      if (ticket.kind === "stream") {
        // Cloudflare Stream: the file goes straight from this browser to Cloudflare.
        const body = new FormData();
        body.append("file", file);
        uploaded = await fetch(ticket.uploadURL, { method: "POST", body }).then((r) => r.ok, () => false);
      } else {
        const { createClient } = await import("@/lib/supabase/browser");
        const { error } = await createClient().storage.from("videos").uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
        uploaded = !error;
      }
      if (!uploaded) {
        setBusy("idle");
        return setMsg({ ok: false, text: t("videoUploadFailed") });
      }
      fd.set("storagePath", ticket.path);
      fd.set("durationSeconds", String(await videoSeconds(file)));
    }
    setBusy("saving");
    // Cover: the image chosen; for a new or replaced video without one, a frame from the video itself.
    const chosen = fd.get("thumb");
    const cover = chosen instanceof File && chosen.size > 0 ? chosen : hasFile && (!v || !v.thumbnailUrl) ? await captureFrame(file) : null;
    if (cover) {
      const up = await uploadThumbnail(cover);
      if ("path" in up) fd.set("thumbnailPath", up.path);
    }
    fd.delete("thumb");
    fd.delete("file");
    fd.set("publish", publish);
    fd.set("locale", locale);
    const res = await saveEpisodeAction(undefined, fd);
    setBusy("idle");
    if (res?.error) return setMsg({ ok: false, text: t(ERR[res.error] ?? "errGeneric") });
    router.refresh();
    onClose();
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="ep-dialog-title"
      className="m-auto w-[min(760px,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white p-0 text-navy-900 shadow-2xl backdrop:bg-navy-950/60"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-navy-900/10 bg-white px-6 py-4">
        <div>
          <p className="text-xs text-navy-900/60">{slot.chapter.name}</p>
          <h2 id="ep-dialog-title" className="text-lg font-bold">{heading}</h2>
        </div>
        <button type="button" onClick={() => ref.current?.close()} aria-label={t("cancel")} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-sky-100">
          <X size={20} aria-hidden />
        </button>
      </div>

      <form ref={formRef} onSubmit={(e) => { e.preventDefault(); submit("1"); }} className="grid gap-5 p-6">
        <input type="hidden" name="videoId" value={v?.id ?? ""} />
        <input type="hidden" name="categoryId" value={slot.chapter.id} />
        <input type="hidden" name="episodeNo" value={slot.episodeNo} />

        {v && (
          <div className="flex items-center gap-4 rounded-xl bg-sky-50 p-3">
            <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-navy-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {v.thumbnailUrl && <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="text-sm">
              <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", v.state === "published" ? "bg-leaf/10 text-leaf" : "bg-sky-100 text-navy-700")}>
                {v.state === "published" ? t("published") : t("draft")}
              </span>
              <p className="mt-1 text-navy-900/70">
                {v.seconds ? t("epLength", { s: v.seconds }) : null} {t("viewers")}: {v.viewers}
              </p>
            </div>
          </div>
        )}

        <fieldset disabled={!canEdit || busy !== "idle"} className="grid gap-5">
          <div>
            <label htmlFor="ep-file" className="text-sm font-medium">{v ? t("epReplaceFile") : `${t("videoFile")} *`}</label>
            <input id="ep-file" name="file" type="file" accept="video/mp4,video/webm,video/quicktime" className="mt-2 block w-full text-sm file:mr-4 file:min-h-11 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white" />
            <p className="mt-1 text-xs text-navy-900/65">{streamOn ? t("videoFileHintStream") : t("videoFileHint")}</p>
          </div>
          <div>
            <label htmlFor="ep-thumb" className="text-sm font-medium">{v ? t("thumbChange") : t("thumbField")}</label>
            <input id="ep-thumb" name="thumb" type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-sm file:mr-4 file:min-h-11 file:rounded-lg file:border-0 file:bg-sky-100 file:px-4 file:font-semibold file:text-navy-900" />
            <p className="mt-1 text-xs text-navy-900/65">{t("thumbHint")}</p>
          </div>

          {LANGS.map((l) => (
            <div key={l.id} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`ep-title-${l.id}`} className="text-sm font-medium">
                  {t("videoTitleField")} ({l.label}){l.id === "ja" ? " *" : ""}
                </label>
                <input id={`ep-title-${l.id}`} name={`title_${l.id}`} defaultValue={v?.texts[l.id]?.title ?? ""} required={l.id === "ja"} maxLength={120} className={field} />
              </div>
              <div>
                <label htmlFor={`ep-desc-${l.id}`} className="text-sm font-medium">{t("videoDescField")} ({l.label})</label>
                <input id={`ep-desc-${l.id}`} name={`desc_${l.id}`} defaultValue={v?.texts[l.id]?.description ?? ""} maxLength={600} className={field} />
              </div>
            </div>
          ))}

          <div className="sm:max-w-sm">
            <label htmlFor="ep-char" className="text-sm font-medium">{t("videoCharacter")}</label>
            <input id="ep-char" name="character" list="ep-characters" defaultValue={v?.character ?? ""} maxLength={60} className={field} />
            <datalist id="ep-characters">
              {characters.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </fieldset>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-3 border-t border-navy-900/10 pt-5">
            <button type="button" disabled={busy !== "idle"} onClick={() => submit(v ? "keep" : "0")} className="min-h-12 rounded-xl border border-navy-900/20 px-5 font-semibold hover:bg-sky-100 disabled:opacity-60">
              {v ? t("save") : t("saveDraft")}
            </button>
            {v?.state !== "published" && (
              <button type="submit" disabled={busy !== "idle"} className="btn-3d disabled:opacity-60">
                {busy === "idle" ? <CheckCircle2 size={18} aria-hidden /> : <Loader2 size={18} className="animate-spin" aria-hidden />}
                {busy === "uploading" ? t("videoUploading") : busy === "saving" ? t("videoSaving") : v ? t("epSavePublish") : t("videoUploadPublish")}
              </button>
            )}
            {busy !== "idle" && v?.state === "published" && <Loader2 size={18} className="animate-spin" aria-label={t("videoSaving")} />}
            <p role="status" className={clsx("text-sm", msg?.ok ? "text-leaf" : "text-seal")}>{msg?.text}</p>
          </div>
        )}
      </form>

      {canEdit && v && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-navy-900/10 bg-sky-50/60 px-6 py-4">
          {v.state === "published" && (
            <form action={setVideoStateAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="videoId" value={v.id} />
              <input type="hidden" name="publish" value="0" />
              <button type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-navy-900/15 bg-white px-3 text-sm font-semibold hover:bg-sky-100">
                <EyeOff size={14} aria-hidden />
                {t("unpublish")}
              </button>
            </form>
          )}
          <DeleteVideo id={v.id} title={v.title} />
        </div>
      )}
    </dialog>
  );
}
