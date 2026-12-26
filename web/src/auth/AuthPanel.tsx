import { useEffect, useRef, useState, type FormEvent } from "react";
import { startLookSync } from "./look";
import { SignupLook, myGender, setMyAvatar, setMyGender, type Gender } from "../app/avatar";
import { EyeIcon } from "../ui/EyeIcon";
import { createPortal } from "react-dom";
import { isSupabaseConfigured, useSupabase } from "../lib/supabase";
import {
  APP_AUTH_CALLBACK, RUDE_NAME, USERNAME_HINT, USERNAME_RE, rudeName, claimUsername, doneRecovering, isNativeApp, sendPasswordReset, sendSignInLink, signInWithUsername, isNetworkError,
  signedOutOnPurpose, startAccount, useAccount, usernameAvailable, usernameEmail, type AuthReason
} from "./account";
import { lastUser, offerToSave, rememberUser, savedSignIn } from "../lib/credentials";

type Tab = "signin" | "signup" | "forgot" | "link";
type Busy = "guest" | "google" | "form" | "signout" | "username" | "reset" | "link" | null;
type Avail = "idle" | "checking" | "free" | "taken" | "bad" | "rude";

const INTRO: Record<AuthReason, string> = {
  signin: "Sign in with your username to play with friends. No email needed.",
  signup: "Choose a username and password. No email needed.",
  rooms: "Sign in with your Ambaro username to create or join rooms.",
  username: "Pick the username other players will see."
};

/** A sign-in problem explained: what happened, what to do, and the one button that fixes it. */
type Fix = { title: string; body: string; act?: "retry" | "link" | "signup" };

async function explain(message: string, name: string): Promise<Fix> {
  if (isNetworkError(message)) return { title: "No internet connection", body: "Check your Wi-Fi or mobile data. Your details are kept.", act: "retry" };
  if (/rate limit|too many|security purposes/i.test(message)) return { title: "Too many tries", body: "For your safety, please wait a minute, then try again." };
  if (/invalid login credentials/i.test(message)) {
    if (await usernameAvailable(name) === true) return { title: `No account called ${name}`, body: "Check the spelling, or create a new account with this name.", act: "signup" };
    return { title: `Wrong password for ${name}`, body: "Check it with the eye button, or sign in another way.", act: "link" };
  }
  if (/email confirmation/i.test(message)) return { title: "Almost there", body: message };
  return { title: "Sign-in didn't work", body: "Something went wrong on our side. Please try again in a moment.", act: "retry" };
}

function friendly(message: string, tab: Tab) {
  if (/invalid login credentials/i.test(message)) return "Wrong username or password.";
  if (/already registered|already exists/i.test(message)) return "That username is taken. Try another one.";
  if (/password/i.test(message) && /least|short|weak/i.test(message)) return "Use a password with at least 6 characters.";
  if (/rate limit|too many/i.test(message)) return "Too many tries. Please wait a minute and try again.";
  return tab === "signup" ? "Could not create the account. Please try again." : "Sign-in didn't work. Please try again.";
}

/** Live "is this username free?" check while typing. */
function useAvailability(name: string, enabled: boolean): Avail {
  const [avail, setAvail] = useState<Avail>("idle");
  useEffect(() => {
    if (!enabled || !name) { setAvail("idle"); return; }
    if (!USERNAME_RE.test(name)) { setAvail("bad"); return; }
    if (rudeName(name)) { setAvail("rude"); return; }
    setAvail("checking");
    let live = true;
    const t = window.setTimeout(() => {
      void usernameAvailable(name).then(ok => { if (live) setAvail(ok === null ? "idle" : ok ? "free" : "taken"); });
    }, 350);
    return () => { live = false; window.clearTimeout(t); };
  }, [name, enabled]);
  return avail;
}

function AvailLine({ avail }: { avail: Avail }) {
  if (avail === "idle") return <small className="auth-hint">{USERNAME_HINT}</small>;
  if (avail === "checking") return <small className="auth-hint">Checking…</small>;
  if (avail === "free") return <small className="auth-hint ok">✓ Available</small>;
  if (avail === "taken") return <small className="auth-hint bad">✗ Already taken</small>;
  if (avail === "rude") return <small className="auth-hint bad">✗ {RUDE_NAME}</small>;
  return <small className="auth-hint bad">{USERNAME_HINT}</small>;
}

export default function AuthPanel({ onProfile }: { onProfile?: () => void } = {}) {
  const account = useAccount();
  const { session, guest, username, ready, recovering } = account;
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reason, setReason] = useState<AuthReason>("signin");
  const [tab, setTab] = useState<Tab>("signin");
  const [name, setName] = useState("");
  // creating an account: who you are and your avatar (chosen here, not on the first screen)
  const [lookGender, setLookGender] = useState<Gender | null>(null);
  const [lookPick, setLookPick] = useState<string | null>(null);
  const applyLook = () => { if (lookGender) setMyGender(lookGender); if (lookPick) setMyAvatar(lookPick); };
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState("");
  const [fix, setFix] = useState<Fix | null>(null);         // a sign-in problem, shown under the password
  const [toast, setToast] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [newPw, setNewPw] = useState(""), [newPw2, setNewPw2] = useState("");
  const [linkEmail, setLinkEmail] = useState(""), [linkSent, setLinkSent] = useState("");
  const [known, setKnown] = useState("");                 // the username used last on this phone
  const pwRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const needsUsername = !!session && !guest && ready && !username;
  const signupAvail = useAvailability(name, open && tab === "signup" && !needsUsername);
  const pickAvail = useAvailability(pick, open && needsUsername);

  useEffect(() => { startAccount(); startLookSync(); }, []);
  useEffect(() => { void lastUser().then(u => setKnown(u)); }, []);
  /* Signing in: the username used last on this phone is already filled in, and the cursor waits in the password box. */
  useEffect(() => {
    if (!open || tab !== "signin" || name || !known) return;
    setName(known);
    window.setTimeout(() => pwRef.current?.focus(), 60);
  }, [open, tab, known]);
  /* The app opens signed out (a reinstall, a new phone): Android offers the saved account, "Continue as …", once. */
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !ready || !isNativeApp() || (session && !guest) || signedOutOnPurpose()) return;
    tried.current = true;
    void (async () => {
      const s = await savedSignIn();
      if (!s || !USERNAME_RE.test(s.username)) return;
      const err = await signInWithUsername(s.username, s.password);
      if (err) { setName(s.username); setTab("signin"); setReason("signin"); setOpen(true); setError("That saved password didn't work. Please type your password."); return; }
      void rememberUser(s.username);
      setToast(`Welcome back, ${s.username}!`);
    })();
  }, [ready, session, guest]);

  useEffect(() => { setFix(null); }, [tab, open]);
  const show = (why: AuthReason) => { setReason(why === "signup" ? "signin" : why); setError(""); setTab(why === "signup" ? "signup" : "signin"); setMenu(false); setOpen(true); };

  // Opened from elsewhere (room buttons, EKAH's "sign in" link, sign-in errors coming back from Google).
  useEffect(() => {
    const onAsk = (e: Event) => show((e as CustomEvent<AuthReason>).detail || "signin");
    window.addEventListener("rc:auth", onAsk);
    const onFail = (e: Event) => { show("signin"); setError(String((e as CustomEvent<string>).detail || "Sign-in didn't work this time. Please try again.")); };
    window.addEventListener("rc:auth-error", onFail);
    const read = (q: string) => new URLSearchParams(q.replace(/^[?#]/, ""));
    const q = read(window.location.search), h = read(window.location.hash);
    if (q.get("error") || h.get("error")) {
      const detail = q.get("error_description") || h.get("error_description") || "";
      show("signin");
      setError(/expired|invalid.*(link|otp)/i.test(detail) ? "That sign-in link has expired. Please try again." : "Sign-in didn't work this time. Please try again.");
      window.history.replaceState(null, "", window.location.pathname);
    } else if (q.get("email") === "confirmed") {
      setToast("Recovery email confirmed. Your account is protected.");
      window.history.replaceState(null, "", window.location.pathname);
    } else if (q.get("signin")) {
      show(q.get("signin") === "rooms" ? "rooms" : "signin");
      window.history.replaceState(null, "", window.location.pathname);
    }
    return () => { window.removeEventListener("rc:auth", onAsk); window.removeEventListener("rc:auth-error", onFail); };
  }, []);

  // A signed-in account without a username (new Google players) is asked to pick one.
  useEffect(() => { if (needsUsername) { setReason("username"); setOpen(true); } }, [needsUsername]);
  // Close the dialog once the player is fully signed in.
  useEffect(() => { if (open && session && !guest && username && !recovering && tab !== "forgot") { setOpen(false); if (tab === "link") { setTab("signin"); setLinkSent(""); } } }, [session, guest, username, recovering]);
  useEffect(() => { if (recovering) { setError(""); setOpen(true); } }, [recovering]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(t); }, [toast]);

  const c = useSupabase();   // loads just after the first screen (lib/supabase.ts); typing a password takes longer

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    const u = name.trim();
    if (!USERNAME_RE.test(u)) { setError(`Usernames are ${USERNAME_HINT}.`); return; }
    if (password.length < 6) { setError("Use a password with at least 6 characters."); return; }
    if (tab === "signup" && signupAvail === "taken") { setError("That username is taken. Try another one."); return; }
    if (tab === "signup" && rudeName(u)) { setError(RUDE_NAME); return; }
    if (tab === "signup" && !lookGender) { setError("Choose Male, Female or Other, then your avatar."); return; }
    setBusy("form"); setError(""); setFix(null);
    try {
      if (guest) await c.auth.signOut();               // a guest creating an account starts a fresh one
      if (tab === "signin") {
        const err = await signInWithUsername(u, password);
        if (err) throw new Error(err);
        setToast(`Welcome back, ${u}!`);
        void rememberUser(u); setKnown(u);
        void offerToSave(u, password);
      } else {
        const { data, error: err } = await c.auth.signUp({ email: usernameEmail(u), password, options: { data: { username: u } } });
        if (err) throw err;
        if (!data.session) throw new Error("Account created, but sign-in is waiting for email confirmation.");
        const claimErr = await claimUsername(u);
        if (claimErr) { setError(claimErr); return; }
        applyLook();
        setToast(`Welcome, ${u}!`);
        void rememberUser(u); setKnown(u);
        void offerToSave(u, password);
      }
      setPassword("");
    } catch (x) {
      const msg = x instanceof Error ? x.message : String(x);
      if (tab === "signin") setFix(await explain(msg, u));
      else setError(/email confirmation/.test(msg) ? msg : isNetworkError(msg) ? "No internet connection. Check your Wi-Fi or mobile data, then try again." : friendly(msg, tab));
    } finally { setBusy(null); }
  };

  /* After Google: pick a username and your own password, so you can also sign in with them (remembered on this
     device; the username-signin function finds Google accounts by username). */
  const askLook = !!session && isGoogle(session) && !myGender();
  const savePick = async (e: FormEvent) => {
    e.preventDefault();
    const u = pick.trim();
    if (pickAvail === "taken") { setError("That username is taken. Try another one."); return; }
    const withPw = !!session && isGoogle(session);
    if (withPw && password.length < 6) { setError("Use a password with at least 6 characters."); return; }
    if (askLook && !lookGender) { setError("Choose Male, Female or Other, then your avatar."); return; }
    setBusy("username"); setError("");
    if (withPw && c) {
      const { error: pwErr } = await c.auth.updateUser({ password });
      if (pwErr) { setBusy(null); setError("Could not save your password. Please try again."); return; }
    }
    const err = await claimUsername(u);
    setBusy(null);
    if (err) setError(err); else { if (askLook) applyLook(); setPassword(""); setToast(`You're ${u} now.`); }
  };

  const sendReset = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("reset"); setError("");
    const err = await sendPasswordReset(resetEmail);
    setBusy(null);
    if (err) setError(err); else setResetSent(true);
  };
  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("link"); setError("");
    const err = await sendSignInLink(linkEmail);
    setBusy(null);
    if (err) setError(err); else setLinkSent(linkEmail.trim().toLowerCase());
  };
  const hide = (email: string) => { const [a, d] = email.split("@"); return a && d ? `${a.slice(0, 3)}•••@${d}` : email; };
  const saveNewPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!c) return;
    if (newPw.length < 6) { setError("Use a password with at least 6 characters."); return; }
    if (newPw !== newPw2) { setError("The two passwords don't match."); return; }
    setBusy("form"); setError("");
    const { error: err } = await c.auth.updateUser({ password: newPw });
    setBusy(null);
    if (err) { setError(/different from the old/i.test(err.message) ? "That's your current password. Choose a new one." : "Could not save the new password. Please try again."); return; }
    setNewPw(""); setNewPw2(""); doneRecovering(); setToast("New password saved. You're signed in.");
  };

  const google = async () => {
    if (!c) return;
    setBusy("google"); setError("");
    if (isNativeApp()) {
      /* the app: Google opens in the phone's browser and comes back into the app (APP_AUTH_CALLBACK), not to the website */
      const { data, error: err } = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: APP_AUTH_CALLBACK, skipBrowserRedirect: true } });
      if (err || !data?.url) { setError("Could not reach Google. Please try again."); setBusy(null); return; }
      window.location.href = data.url;
      window.setTimeout(() => setBusy(null), 4000);
      return;
    }
    const { error: err } = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/` } });
    if (err) { setError("Could not reach Google. Please try again."); setBusy(null); }
  };
  const playAsGuest = async () => {
    if (!c) return;
    setBusy("guest"); setError("");
    const { error: err } = await c.auth.signInAnonymously();
    setBusy(null);
    if (err) setError("Could not start guest play. Please try again.");
    else { setOpen(false); setToast("Playing as a guest on this device."); }
  };
  const signOut = async () => {
    if (!c) return;
    setBusy("signout");
    await c.auth.signOut();
    setBusy(null); setMenu(false); setToast("Signed out.");
  };

  if (!isSupabaseConfigured) {
    return <button className="account-trigger" onClick={() => setToast("Accounts are not set up in this version of the site.")}>Sign in{toast && createPortal(<span className="auth-toast" role="status">{toast}</span>, document.body)}</button>;
  }

  const shownName = username ?? (guest ? "Guest" : session ? "Pick a username" : "");
  const header = session
    ? <div className="account-user" ref={menuRef}>
        <button className="account-trigger" onClick={() => needsUsername ? show("username") : setMenu(v => !v)} aria-expanded={menu}>
          <span className="account-avatar">{(username ?? "G").slice(0, 1).toUpperCase()}</span>
          <span>{shownName}</span>
        </button>
        {menu && <div className="account-popover">
          {guest ? <>
            <strong>Playing as a guest</strong>
            <p>Your games stay on this device. Create a username to play with friends in rooms.</p>
            <button className="account-secondary auth-strong" onClick={() => { show("signin"); setTab("signup"); }}>Create an account</button>
            <button className="account-secondary" onClick={() => show("signin")}>I have an account</button>
          </> : <>
            <strong>{username}</strong>
            <p>{isGoogle(session) ? "Signed in with Google" : "Ambaro account"}</p>
            {onProfile && <button className="account-secondary auth-strong" onClick={() => { setMenu(false); onProfile(); }}>My profile</button>}
          </>}
          <button className="account-secondary" disabled={busy !== null} onClick={() => void signOut()}>Sign out</button>
        </div>}
      </div>
    : <button className="account-trigger" onClick={() => show("signin")}>Sign in</button>;

  const recoveryDialog = <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
    <div className="auth-kicker">AMBARO</div>
    <h2 id="auth-title">Set a new password</h2>
    <p className="auth-intro">{username ? `For ${username}. ` : ""}Choose a new password to finish resetting it.</p>
    <form onSubmit={e => void saveNewPassword(e)} className="auth-form">
      <label>New password<input type="password" autoFocus autoComplete="new-password" minLength={6} required value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="At least 6 characters" /></label>
      <label>Confirm new password<input type="password" autoComplete="new-password" minLength={6} required value={newPw2} onChange={e => setNewPw2(e.target.value)} placeholder="Type it again" /></label>
      <button className="auth-option auth-primary" type="submit" disabled={busy !== null}>{busy === "form" ? "Saving…" : "Save new password"}</button>
    </form>
    {error && <p className="auth-error" role="alert">{error}</p>}
  </section>;

  const forgotDialog = <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
    <button className="auth-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
    <div className="auth-kicker">AMBARO</div>
    <h2 id="auth-title">Forgot your password?</h2>
    {resetSent
      ? <p className="auth-message" role="status">If that email is on a Ambaro account, a reset link is on its way. Open it on this device to choose a new password.</p>
      : <>
        <p className="auth-intro">Enter the recovery email you added to your account. We'll email you a link to choose a new password.</p>
        <form onSubmit={e => void sendReset(e)} className="auth-form">
          <label>Recovery email<input type="email" autoFocus autoComplete="email" required value={resetEmail} onChange={e => setResetEmail(e.target.value)} placeholder="you@example.com" /></label>
          <button className="auth-option auth-primary" type="submit" disabled={busy !== null}>{busy === "reset" ? "Sending…" : "Email me a reset link"}</button>
        </form>
        <small className="auth-footnote">No recovery email on your account? Then the password can't be reset — you can create a new account with a new username.</small>
      </>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    <button className="auth-link" onClick={() => { setTab("signin"); setError(""); setResetSent(false); }}>← Back to sign in</button>
  </section>;

  const linkDialog = <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
    <button className="auth-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
    <div className="auth-kicker">AMBARO</div>
    {linkSent ? <>
      <h2 id="auth-title">Check your email</h2>
      <p className="auth-message" role="status">If <b>{hide(linkSent)}</b> is the recovery email on an Ambaro account, a sign-in link is on its way. Open it on this phone and tap the button: Ambaro opens already signed in. The link works once, for 1 hour.</p>
      {isNativeApp() && <a className="auth-option auth-primary" href="intent://#Intent;package=com.google.android.gm;end">Open Gmail</a>}
      <button className="auth-link" disabled={busy !== null} onClick={e => void sendLink(e as unknown as FormEvent)}>{busy === "link" ? "Sending…" : "Send it again"}</button>
    </> : <>
      <h2 id="auth-title">Sign in with an email link</h2>
      <p className="auth-intro">No password needed. Enter the recovery email you added to your account and we'll email you a one-tap sign-in link.</p>
      <form onSubmit={e => void sendLink(e)} className="auth-form">
        <label>Recovery email<input type="email" autoFocus autoComplete="email" required value={linkEmail} onChange={e => setLinkEmail(e.target.value)} placeholder="you@gmail.com" /></label>
        <button className="auth-option auth-primary" type="submit" disabled={busy !== null}>{busy === "link" ? "Sending…" : "Email me a sign-in link"}</button>
      </form>
      <small className="auth-footnote">No recovery email on your account? Sign in with your password, then add one in Profile.</small>
    </>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    <button className="auth-link" onClick={() => { setTab("signin"); setError(""); setLinkSent(""); }}>← Back to sign in</button>
  </section>;

  const dialog = recovering && session ? recoveryDialog : tab === "forgot" ? forgotDialog : tab === "link" ? linkDialog : needsUsername
    ? <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
        <div className="auth-kicker">AMBARO</div>
        <h2 id="auth-title">Pick your username</h2>
        <p className="auth-intro">{session && isGoogle(session) ? "Pick a username and your own password. Next time you can sign in with them, or with Google again." : INTRO.username}</p>
        <form onSubmit={e => void savePick(e)} className="auth-form">
          <label>Username<input autoFocus name="username" autoComplete="username" maxLength={16} value={pick} onChange={e => setPick(e.target.value.replace(/\s/g, ""))} placeholder="e.g. RaviKing" /></label>
          <AvailLine avail={pickAvail} />
          {session && isGoogle(session) && <>
            <label>Password<span className="auth-pw"><input name="password" id="rc-password" type={showPw ? "text" : "password"} autoComplete="new-password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPw(v => !v)} aria-pressed={showPw} aria-label={showPw ? "Hide password" : "Show password"}><EyeIcon open={!showPw} /></button></span></label>
          </>}
          {askLook && <SignupLook gender={lookGender} onGender={setLookGender} pick={lookPick} onPick={setLookPick} />}
          <button className="auth-option auth-primary" type="submit" disabled={busy !== null || pickAvail !== "free"}>{busy === "username" ? "Saving…" : "Save username"}</button>
        </form>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-link" disabled={busy !== null} onClick={() => void signOut()}>Sign out instead</button>
      </section>
    : <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
        <div className="auth-kicker">AMBARO</div>
        <h2 id="auth-title">{tab === "signin" ? (known && name === known ? `Welcome back, ${known}` : "Welcome back") : "Create your account"}</h2>
        <p className="auth-intro">{reason === "rooms" ? INTRO.rooms : tab === "signup" ? "Choose a username and password. No email needed." : INTRO.signin}</p>
        <div className="auth-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "signin"} className={tab === "signin" ? "on" : ""} onClick={() => { setTab("signin"); setError(""); }}>Sign in</button>
          <button role="tab" aria-selected={tab === "signup"} className={tab === "signup" ? "on" : ""} onClick={() => { setTab("signup"); setError(""); }}>Create account</button>
        </div>
        <form onSubmit={e => void submit(e)} className="auth-form">
          <label>Username<input name="username" id="rc-username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={16} required value={name} onChange={e => setName(e.target.value.replace(/\s/g, ""))} placeholder="Your username" /></label>
          {tab === "signup" && <AvailLine avail={signupAvail} />}
          <label>Password<span className="auth-pw"><input ref={pwRef} name="password" id="rc-password" type={showPw ? "text" : "password"} autoComplete={tab === "signin" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPw(v => !v)} aria-pressed={showPw} aria-label={showPw ? "Hide password" : "Show password"}><EyeIcon open={!showPw} /></button></span></label>
          {tab === "signup" && <SignupLook gender={lookGender} onGender={setLookGender} pick={lookPick} onPick={setLookPick} />}
          {fix && tab === "signin" && <div className={`auth-fix${fix.act === "retry" ? " warn" : ""}`} role="alert"><b>{fix.title}</b><span>{fix.body}</span></div>}
          <button className="auth-option auth-primary" type="submit" disabled={busy !== null || (tab === "signup" && signupAvail === "taken")}>{busy === "form" ? "Please wait…" : tab === "signin" ? (fix?.act === "retry" || fix?.act === "link" ? "Try again" : "Sign in") : "Create account"}</button>
          {fix?.act === "signup" && tab === "signin" && <button type="button" className="auth-option" onClick={() => { setTab("signup"); setError(""); }}>Create account “{name}”</button>}
        </form>
        {tab === "signin" && <button className="auth-option auth-mail" onClick={() => { setTab("link"); setError(""); setLinkSent(""); }}>✉ Email me a sign-in link</button>}
        {tab === "signin" && <button className="auth-link" onClick={() => { setTab("forgot"); setError(""); setResetSent(false); }}>Forgot password?</button>}
        {tab === "signin" && known && name === known && <button className="auth-link" onClick={() => { setName(""); setPassword(""); setKnown(""); }}>Not {known}? Use another account</button>}
        {tab === "signup" && <small className="auth-footnote">No email needed. You can add a recovery email later from your profile, so you can reset a forgotten password.</small>}
        <div className="auth-divider"><span>or</span></div>
        <button className="auth-option" disabled={busy !== null} onClick={() => void google()}>{busy === "google" ? "Connecting to Google…" : "Continue with Google"}</button>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {!session && reason !== "rooms" && <button className="auth-link" disabled={busy !== null} onClick={() => void playAsGuest()}>{busy === "guest" ? "Starting…" : "Just play as a guest (no rooms)"}</button>}
      </section>;

  return <>
    {header}
    {open && createPortal(<div className="auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !recovering) setOpen(false); }}>{dialog}</div>, document.body)}
    {toast && createPortal(<span className="auth-toast" role="status">{toast}</span>, document.body)}
  </>;
}

function isGoogle(s: { user: { app_metadata?: { provider?: string } } }) {
  return s.user.app_metadata?.provider === "google";
}
