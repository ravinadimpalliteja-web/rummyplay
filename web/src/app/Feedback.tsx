/* Settings → About → Send feedback: a problem, an idea or anything else, with an optional screenshot picked from the
   phone's photos. The app adds its version and the phone model by itself (never passwords or chat). Saved privately
   in Supabase (send_feedback, table app_feedback). With no connection the message waits on the phone and is sent
   when the app is next online. */
import { useEffect, useState } from "react";
import { App as NativeApp } from "@capacitor/app";
import { loadSupabase } from "../lib/supabase";
import { AxSheet } from "./AccountSection";

type Kind = "problem" | "idea" | "other";
interface Pending { kind: Kind; message: string; app: string; device: string; screen: string; photo: string | null; at: number }

const QUEUE_KEY = "rc-feedback-queue";
const KINDS: [Kind, string][] = [["problem", "Problem"], ["idea", "Idea"], ["other", "Other"]];
const MAX_PHOTO = 650_000;   // characters of the data URL (the database takes up to 700 000)

/** "Android 14 · Redmi Note 12" from the WebView's user agent, or the browser's platform on the website. */
export function deviceLine(ua = navigator.userAgent): string {
  const a = /Android ([\d.]+);\s*([^;)]*?)(?:\s+Build\/[^;)]*)?[;)]/.exec(ua);
  if (a) { const model = a[2].trim(); return model && model !== "K" && model !== "wv" ? `Android ${a[1]} · ${model}` : `Android ${a[1]}`; }
  if (/iPhone|iPad/.test(ua)) return /iPad/.test(ua) ? "iPad" : "iPhone";
  return /Windows/.test(ua) ? "Windows browser" : /Mac OS/.test(ua) ? "Mac browser" : "Browser";
}

async function appVersion(): Promise<string> {
  try { const i = await NativeApp.getInfo(); return `${i.version} (${i.build})`; } catch { return "website"; }
}

function readQueue(): Pending[] {
  try { const q = JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]"); return Array.isArray(q) ? q : []; } catch { return []; }
}
function writeQueue(q: Pending[]): void {
  try { if (q.length) window.localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-5))); else window.localStorage.removeItem(QUEUE_KEY); }
  catch { /* storage full or off: drop the photos and keep the words */
    try { window.localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-5).map(p => ({ ...p, photo: null })))); } catch { /* storage off */ }
  }
}

/** "sent", "wait" (no connection: try again later) or "drop" (refused for good, e.g. over the daily limit). */
async function sendOne(p: Pending): Promise<"sent" | "wait" | "drop"> {
  const c = await loadSupabase().catch(() => undefined);
  if (c === undefined) return "wait";                    // couldn't load the library this time: try again later
  if (!c) return "drop";
  try {
    const { data, error } = await c.rpc("send_feedback", {
      p_kind: p.kind, p_message: p.message, p_app_version: p.app, p_device: p.device, p_screen: p.screen, p_photo: p.photo,
    });
    if (error) return "wait";
    if (data === "BAD_PHOTO" && p.photo) return sendOne({ ...p, photo: null });
    return data === "OK" ? "sent" : "drop";
  } catch { return "wait"; }
}

let flushing = false;
/** Sends messages written while offline. Called when the app starts and whenever the phone comes back online. */
export async function flushFeedback(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const left: Pending[] = [];
    for (const p of readQueue()) if ((await sendOne(p)) === "wait") left.push(p);
    writeQueue(left);
  } finally { flushing = false; }
}

let started = false;
export function startFeedbackQueue(): void {
  if (started) return;
  started = true;
  void flushFeedback();
  window.addEventListener("online", () => { void flushFeedback(); });
}

/** A photo from the phone, made small (longest side 1280 px, JPEG) so it fits in the message. */
async function shrink(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    for (const [side, q] of [[1280, 0.72], [960, 0.6], [720, 0.5]] as const) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", q);
      if (data.startsWith("data:image/jpeg") && data.length <= MAX_PHOTO) return data;
    }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

const PEN = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>;

/** The row at the top of Settings → About. */
export function FeedbackRow({ username }: { username: string | null }) {
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState<null | "sent" | "later">(null);
  useEffect(() => { if (!thanks) return; const id = window.setTimeout(() => setThanks(null), 3200); return () => window.clearTimeout(id); }, [thanks]);
  return <>
    <button type="button" className="rx-row rx-link fb-row" onClick={() => setOpen(true)}>
      <span className="ax-ic">{PEN}</span>
      <span className="rx-row-text"><strong>Send feedback</strong><span>Report a problem or share an idea</span></span>
      <span className="ax-chev">›</span>
    </button>
    {open && <FeedbackSheet username={username} onClose={() => setOpen(false)} onSent={r => { setOpen(false); setThanks(r); }} />}
    {thanks && <div className="fb-thanks" role="status"><b>Thanks! Your feedback was {thanks === "sent" ? "sent" : "saved"}.</b>
      <span>{thanks === "sent" ? "We read every message." : "You're offline: it's sent as soon as you're back online."}</span></div>}
  </>;
}

function FeedbackSheet({ username, onClose, onSent }: { username: string | null; onClose: () => void; onSent: (r: "sent" | "later") => void }) {
  const [kind, setKind] = useState<Kind>("problem");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState("");
  const [app, setApp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const device = deviceLine();
  useEffect(() => { void appVersion().then(setApp); }, []);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setPhotoMsg("Adding…");
    const d = await shrink(f);
    setPhoto(d);
    setPhotoMsg(d ? "" : "That picture couldn't be added. Try another one.");
  };

  const send = async () => {
    const message = text.trim();
    if (!message) { setErr("Please write a few words first."); return; }
    setBusy(true); setErr("");
    const p: Pending = { kind, message: message.slice(0, 1000), app: app || "unknown", device, screen: "settings", photo, at: Date.now() };
    const r = await sendOne(p);
    setBusy(false);
    if (r === "sent") { onSent("sent"); return; }
    if (r === "wait") { writeQueue([...readQueue(), p]); onSent("later"); return; }
    setErr("You've sent a lot of feedback today. Please try again tomorrow.");
  };

  return <AxSheet title="Send feedback" onClose={onClose}>
    <p>Tell us what happened. We read every message.</p>
    <div className="rx-seg3 fb-kinds" role="radiogroup" aria-label="Type of feedback">{KINDS.map(([k, label]) =>
      <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{label}</button>)}</div>
    <textarea className="fb-text" value={text} maxLength={1000} rows={4} aria-label="Your feedback"
      placeholder={kind === "problem" ? "What went wrong? Which game?" : kind === "idea" ? "What would make Ambaro better?" : "Write your message"}
      onChange={e => { setText(e.target.value); setErr(""); }} />
    <label className="fb-photo">
      <input type="file" accept="image/*" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      {photo ? <img src={photo} alt="Screenshot to send" /> : <span className="fb-thumb" aria-hidden="true">+</span>}
      <span><b>{photo ? "Screenshot added" : "+ Add a screenshot"}</b><small>{photoMsg || (photo ? "Tap to choose a different one" : "Pick one from your photos (optional)")}</small></span>
      {photo && <button type="button" className="fb-remove" aria-label="Remove screenshot" onClick={e => { e.preventDefault(); setPhoto(null); }}>×</button>}
    </label>
    <p className="fb-auto">Sent with it: version {app || "…"} · {device}{username ? ` · ${username}` : ""}. No passwords or chat.</p>
    {err && <p className="ax-err" role="alert">{err}</p>}
    <button type="button" className="ax-keep" disabled={busy} onClick={() => { void send(); }}>{busy ? "Sending…" : "Send"}</button>
    <button type="button" className="ax-ghost" onClick={onClose}>Cancel</button>
  </AxSheet>;
}
