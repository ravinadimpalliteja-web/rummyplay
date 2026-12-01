/* The Account part of the Profile tab, in the app's own look: one dark list (Recovery email, Change password,
   Sign out, Delete my account); changing the password or the email, and deleting, open in a sheet from the bottom.
   Guests get "Save your progress" with Create account and Sign in instead. Same account rules as the website's
   profile page (src/auth/ProfilePage.tsx). */
import { useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../lib/supabase";
import { isUsernameAccount, openAuth, pendingEmail, recoveryEmail, setRecoveryEmail, useAccount } from "../auth/account";

const I = {
  mail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>,
  key: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8M16 7l2 2" /></svg>,
  out: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>,
  bin: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>,
};

/** A sheet that slides up from the bottom, in the app's look. */
export function AxSheet({ title, onClose, danger, children }: { title: string; onClose: () => void; danger?: boolean; children: ReactNode }) {
  return <div className="ax-scrim" role="presentation" onClick={onClose}>
    <div className={`ax-sheet${danger ? " danger" : ""}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
      <h3>{title}</h3>
      {children}
    </div>
  </div>;
}

/** Create account and Sign in, for guests. */
export function SaveProgressCard() {
  return <section className="ax-save" aria-label="Save your progress">
    <strong>Save your progress</strong>
    <p>Create a free account to keep your coins and wins on any phone, and play with friends.</p>
    <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => openAuth("signup")}>CREATE ACCOUNT</button>
    <button type="button" className="ax-ghost" onClick={() => openAuth("signin")}>Sign in</button>
  </section>;
}

export default function AccountSection() {
  const { ready, session, guest, username } = useAccount();
  const [sheet, setSheet] = useState<null | "password" | "email" | "delete" | "signout">(null);
  const c = supabase;
  if (!c || !ready) return null;
  if (!session || guest) return <><h2 className="rx-kicker">ACCOUNT</h2><SaveProgressCard /></>;
  const google = session.user.app_metadata?.provider === "google";
  const current = recoveryEmail(session), pending = pendingEmail(session);
  const close = () => setSheet(null);
  return <>
    <h2 className="rx-kicker">ACCOUNT</h2>
    <section className="rx-card-box rx-list ax-list" aria-label="Account">
      {google
        ? <div className="rx-row"><span className="ax-ic">{I.mail}</span><span className="rx-row-text"><strong>Recovery</strong><span>Protected by your Google sign-in</span></span><span className="ax-chip">✓ Google</span></div>
        : <button type="button" className="rx-row rx-link" onClick={() => setSheet("email")}><span className="ax-ic">{I.mail}</span>
            <span className="rx-row-text"><strong>Recovery email</strong><span>{pending ? `Confirm the link sent to ${pending}` : current ?? "Add one to reset a forgotten password"}</span></span>
            {current && !pending ? <span className="ax-chip">✓ Protected</span> : <span className="ax-chip warn">{pending ? "Waiting" : "Add"}</span>}</button>}
      {isUsernameAccount(session) && <button type="button" className="rx-row rx-link" onClick={() => setSheet("password")}><span className="ax-ic">{I.key}</span><span className="rx-row-text"><strong>Change password</strong></span><span className="ax-chev">›</span></button>}
      <button type="button" className="rx-row rx-link" onClick={() => setSheet("signout")}><span className="ax-ic">{I.out}</span><span className="rx-row-text"><strong>Sign out</strong></span><span className="ax-chev">›</span></button>
      <button type="button" className="rx-row rx-link ax-danger-row" onClick={() => setSheet("delete")}><span className="ax-ic">{I.bin}</span><span className="rx-row-text"><strong>Delete my account</strong></span><span className="ax-chev">›</span></button>
    </section>
    {sheet === "password" && <PasswordSheet onClose={close} />}
    {sheet === "email" && <EmailSheet onClose={close} current={current} />}
    {sheet === "signout" && <AxSheet title="Sign out?" onClose={close}>
      <p>Your progress stays safe in your account. Sign in again any time with your username.</p>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { void c.auth.signOut(); close(); }}>SIGN OUT</button>
      <button type="button" className="ax-ghost" onClick={close}>Cancel</button>
    </AxSheet>}
    {sheet === "delete" && <DeleteSheet username={username} onClose={close} />}
  </>;
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const c = supabase; if (!c) return;
    setMsg(""); setErr("");
    if (pw.length < 6) { setErr("Use a password with at least 6 characters."); return; }
    if (pw !== pw2) { setErr("The two passwords don't match."); return; }
    setBusy(true);
    const { error } = await c.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setErr(/different from the old/i.test(error.message) ? "That's your current password. Choose a new one." : "Could not change the password. Please try again.");
    else { setPw(""); setPw2(""); setMsg("Password changed."); }
  };
  return <AxSheet title="Change password" onClose={onClose}>
    <form className="ax-form" onSubmit={e => void save(e)}>
      <label>New password<input type="password" autoComplete="new-password" minLength={6} value={pw} onChange={e => setPw(e.target.value)} placeholder="At least 6 characters" /></label>
      <label>Type it again<input type="password" autoComplete="new-password" minLength={6} value={pw2} onChange={e => setPw2(e.target.value)} placeholder="The same password" /></label>
      {err && <p className="ax-err" role="alert">{err}</p>}
      {msg && <p className="ax-ok" role="status">{msg}</p>}
      <button className="rx-btn rx-saffron rx-wide" type="submit" disabled={busy || !pw}>{busy ? "SAVING…" : "SAVE PASSWORD"}</button>
      <button type="button" className="ax-ghost" onClick={onClose}>{msg ? "Done" : "Cancel"}</button>
    </form>
  </AxSheet>;
}

function EmailSheet({ onClose, current }: { onClose: () => void; current: string | null }) {
  const [email, setEmail] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [sent, setSent] = useState("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const error = await setRecoveryEmail(email);
    setBusy(false);
    if (error) { setErr(error); return; }
    setSent(email.trim().toLowerCase()); setEmail("");
  };
  return <AxSheet title={current ? "Change recovery email" : "Add a recovery email"} onClose={onClose}>
    {sent ? <>
      <p className="ax-ok">We sent a confirmation link to <b>{sent}</b>. Open it to finish. (Check spam if you don't see it.)</p>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={onClose}>DONE</button>
    </> : <form className="ax-form" onSubmit={e => void save(e)}>
      <p>{current ? <>Password resets go to <b>{current}</b>. You still sign in with your username.</> : "So you can reset your password if you ever forget it. You still sign in with your username; the email stays private."}</p>
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
      {err && <p className="ax-err" role="alert">{err}</p>}
      <button type="submit" className="rx-btn rx-saffron rx-wide" disabled={busy}>{busy ? "SENDING…" : "SEND CONFIRMATION"}</button>
      <button type="button" className="ax-ghost" onClick={onClose}>Cancel</button>
    </form>}
  </AxSheet>;
}

function DeleteSheet({ username, onClose }: { username: string | null; onClose: () => void }) {
  const [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const word = username ?? "DELETE";
  const del = async () => {
    const c = supabase; if (!c) return;
    setBusy(true); setErr("");
    const { error } = await c.rpc("delete_my_account");
    if (error) { setBusy(false); setErr("Could not delete the account. Please try again."); return; }
    await c.auth.signOut({ scope: "local" });
    setBusy(false);
    onClose();
  };
  return <AxSheet title="Delete your account?" danger onClose={onClose}>
    <p>Your username, coins, looks and saved games are removed, and your username becomes free for someone else. This can't be undone.</p>
    <label className="ax-form"><span>Type <b>{word}</b> to confirm</span><input value={typed} onChange={e => setTyped(e.target.value)} autoCapitalize="none" spellCheck={false} aria-label="Confirm deletion" placeholder={word} /></label>
    {err && <p className="ax-err" role="alert">{err}</p>}
    <button type="button" className="ax-red" disabled={busy || typed.trim().toLowerCase() !== word.toLowerCase()} onClick={() => void del()}>{busy ? "DELETING…" : "DELETE MY ACCOUNT"}</button>
    <button type="button" className="ax-keep" onClick={onClose}>KEEP MY ACCOUNT</button>
  </AxSheet>;
}
