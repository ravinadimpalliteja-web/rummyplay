/* The app-style game lobby (Android app only; the website keeps <PlayStart>'s page). Same props as <PlayStart>, so
   every game that uses it gets this lobby: big artwork with a back arrow and a rules button, the game's name, a
   "Continue your game" card when there is one, "How do you want to play?" mode cards (vs Computer, Pass & Play when the
   game has it, With Friends), that mode's own options, the game's extra options (token sets, dice, start rule…) and a
   big PLAY button at the bottom. Nothing the game offers is removed: the same controls, laid out like an app. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GameArtDefs } from "../home/GameArt";
import { CPU_LEVELS, RoomAccountLine, type StartProps } from "../room/RoomScreens";
import { bgVars, useBg } from "./theme";
import "./app-lobby.css";
import { AmbaroIcon } from "../ui/AmbaroIcon";
import { COIN_SRC } from "../ui/Coin";
import { useWallet } from "../economy/wallet";

/* Each game's own colour (round 8): the lobby header, the chosen options and the sheets take it, in every app colour.
   Same colours as the plain-HTML games' lobbies (public/app-skin.css html.rc-skin-<game>). */
const GAME_COLOUR: Record<string, [string, string]> = { "Ludo": ["#127A50", "#0A4D33"], "Snakes & Ladders": ["#0F6672", "#083E47"] };

/* games · wins · day streak, from this phone's running totals (public/app-mode.js rcTally) */
const STAT_ID: Record<string, string> = { "Ludo": "ludo", "Snakes & Ladders": "snakes" };
function Stats({ game }: { game: string }) {
  const id = STAT_ID[game];
  const w = window as unknown as { rcStats?: (g: string) => { played: number; wins: number; streak: number } };
  if (!id || !w.rcStats) return null;
  const st = w.rcStats(id);
  if (!st.played) return null;      // a new player never sees a row of zeros
  return <div className="al-stats" aria-label="Your stats">
    <div><b>{st.played}</b><small>games</small></div><div><b>{st.wins}</b><small>wins</small></div>
    <div><b>{st.streak ? <><AmbaroIcon name="flame" size={16} />{st.streak}</> : 0}</b><small>day streak</small></div>
  </div>;
}

type Mode = "computer" | "pass" | "friends";
const MODE_KEY = (game: string) => `rc-tab-${game.toLowerCase().replace(/[^a-z]+/g, "-")}`;

const I = {
  back: <path d="M15 5l-7 7 7 7" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>,
  bot: <><rect x="4" y="7" width="16" height="12" rx="3" /><path d="M12 7V4" /><circle cx="9" cy="13" r="1.3" fill="currentColor" /><circle cx="15" cy="13" r="1.3" fill="currentColor" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  friends: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.3.2 4 1.8 4.5 4.5" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />,
  close: <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>,
};
const Ico = ({ d, size = 24 }: { d: keyof typeof I; size?: number }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[d]}</svg>;

export default function AppLobby(p: StartProps) {
  const f = p.friends;
  const hasPass = !!p.passPlay && !!p.passStart;
  const [mode, setModeState] = useState<Mode>(() => {
    if (p.msg) return "friends";
    try {
      const t = window.localStorage.getItem(MODE_KEY(p.game));
      return t === "friends" ? "friends" : t === "pass" && hasPass ? "pass" : "computer";
    } catch { return "computer"; }
  });
  const setMode = (m: Mode) => { setModeState(m); try { window.localStorage.setItem(MODE_KEY(p.game), m); } catch { /* storage off */ } };
  const [rules, setRules] = useState(false);
  const [look, setLook] = useState<string | null>(null);      // which Look preview was tapped (opens the sheet there)
  useEffect(() => { if (look) requestAnimationFrame(() => document.getElementById(`look-${look}`)?.scrollIntoView({ block: "start" })); }, [look]);
  const bg = useBg();
  const coins = useWallet().coins;
  // a slim bar in the game's colour slides down once half the banner has scrolled away (Back and the game's name stay at hand)
  const heroRef = useRef<HTMLElement>(null);
  const [bar, setBar] = useState(false);
  useEffect(() => {
    const h = heroRef.current;
    if (!h || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(es => setBar(es[es.length - 1].intersectionRatio < 0.5), { rootMargin: "-60px 0px 0px 0px", threshold: [0, 0.5, 1] });
    io.observe(h);
    return () => io.disconnect();
  }, []);

  // fill the screen on tall phones: taller tiles and banner, more space between rows (public/app-mode.js rcFill)
  const pageRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const page = pageRef.current, fill = (window as unknown as { rcFill?: (o: object) => () => void }).rcFill;
    const col = page?.querySelector(".al-body");
    if (!page || !col || !fill) return;
    return fill({ col, hero: heroRef.current, dock: () => page.querySelector(".al-play"), grow: ".al-tiles>*,.al-look" });
  }, []);

  // the three ways to play, as tiles in one row
  const card = (m: Mode, icon: keyof typeof I, title: string, sub: string) =>
    <button type="button" role="radio" aria-checked={mode === m} className={`al-tile${mode === m ? " on" : ""}`} onClick={() => setMode(m)}>
      <span className="al-tile-ico"><Ico d={icon} size={22} /></span>
      <strong>{title}</strong><small>{sub}</small>
    </button>;

  const n = p.vsComputer.count;
  const play = mode === "computer" ? { label: p.vsComputer.playLabel?.replace(/\s*→$/, "") ?? `START · vs ${n}`, go: p.vsComputer.onPlay, busy: false }
    : mode === "pass" ? { label: "START · PASS & PLAY", go: p.passStart!, busy: false }
    : { label: f.busy ? "Connecting…" : "CREATE A ROOM", go: f.onCreate, busy: f.busy };

  const gc = GAME_COLOUR[p.game] ?? ["#7A1426", "#4A0510"];
  return <section className="al-page" ref={pageRef} style={{ ...bgVars(bg), "--gc": gc[0], "--gc-d": gc[1] } as CSSProperties}>
    <GameArtDefs />
    <div className="al-scroll">
      <header className="al-hero" ref={heroRef}>
        <div className="al-hero-bg" aria-hidden="true">{p.art}</div>
        <div className="al-hero-art" aria-hidden="true">{p.art}</div>
        <div className="al-hero-shade" aria-hidden="true" />
        <div className="al-hero-top">
          <button type="button" className="al-round" onClick={p.onBack} aria-label="Back"><Ico d="back" /></button>
          <span className="al-coins" role="img" aria-label={`${coins} lotus coins`}><img src={COIN_SRC} alt="" width={30} height={30} draggable={false} />{coins.toLocaleString("en-IN")}</span>
          {p.rules && <button type="button" className="al-round" onClick={() => setRules(true)} aria-label="How to play" aria-haspopup="dialog"><Ico d="help" size={22} /></button>}
        </div>
        <div className="al-hero-title">
          <h1 className={p.game.length > 10 ? "al-long" : undefined}>{p.game}</h1>
          <p>{p.meta ?? p.tagline}</p>
        </div>
      </header>

      <div className="al-body">
        <Stats game={p.game} />
        {p.extra && <div className="al-extra">{p.extra}</div>}

        {p.variant && <div className="al-seg al-variant" role="radiogroup" aria-label={p.variant.label}>
          {p.variant.options.map(o => <button key={o.id} type="button" role="radio" aria-checked={p.variant!.value === o.id} className={p.variant!.value === o.id ? "on" : ""} onClick={() => p.variant!.onChange(o.id)}>{o.name}{o.sub && <small>{o.sub}</small>}</button>)}
        </div>}

        <p className="al-kicker" id="al-modes">HOW DO YOU WANT TO PLAY?</p>
        <div className={`al-tiles${hasPass ? "" : " two"}`} role="radiogroup" aria-labelledby="al-modes">
          {card("computer", "bot", "vs Computer", "works offline")}
          {hasPass && card("pass", "phone", "Pass & Play", "one phone")}
          {card("friends", "friends", "Friends", "room code")}
        </div>

        {mode === "computer" && <div className="al-box">
          <div className="al-row">
            <span className="al-row-label">Opponents</span>
            <div className="al-seg" role="group" aria-label="Computer players">
              {p.vsComputer.options.map(n => <button key={n} type="button" className={p.vsComputer.count === n ? "on" : ""} aria-pressed={p.vsComputer.count === n} onClick={() => p.vsComputer.onCount(n)}>{n}</button>)}
            </div>
          </div>
          {p.vsComputer.level && <div className="al-row al-row-level">
            <span className="al-row-label">Level</span>
            <div className="al-seg al-level" role="radiogroup" aria-label="Computer level">
              {CPU_LEVELS.map(l => <button key={l.id} type="button" role="radio" className={p.vsComputer.level!.value === l.id ? "on" : ""} aria-checked={p.vsComputer.level!.value === l.id} onClick={() => p.vsComputer.level!.onLevel(l.id)}>{l.name}<small>{l.note}</small></button>)}
            </div>
          </div>}
        </div>}

        {mode === "pass" && <div className="al-box al-pass">{p.passPlay}</div>}

        {mode === "friends" && <div className="al-box al-friends">
          <RoomAccountLine />
          {f.onQuick && <button type="button" className="al-quick" disabled={f.busy} onClick={f.onQuick}>
            <span className="al-quick-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg></span>
            <span className="al-quick-tx"><b>Quick match</b><small>Play people online now · computers fill empty seats after 10 s</small></span>
          </button>}
          <p className="al-or"><span>Join a friend's room</span></p>
          <div className="al-join">
            <input value={f.code} maxLength={4} autoCapitalize="characters" autoComplete="off" aria-label="Room code" placeholder="Code" onChange={e => f.onCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <input value={f.pass} maxLength={4} inputMode="numeric" autoComplete="off" aria-label="Passcode" placeholder="Passcode" onChange={e => f.onPass(e.target.value.replace(/\D/g, ""))} />
            <button type="button" className="al-join-btn" disabled={f.busy} onClick={f.onJoin}>Join</button>
          </div>
          <p className="al-note">Or create your own room with the button below and share the code. Empty seats can be filled with computer players.</p>
        </div>}

        {p.msg && <p className="al-msg" role="alert">{p.msg}</p>}

        {p.look ? <>
          {/* the looks (board, tokens, dice…) on the main screen: tap one to change it */}
          <p className="al-kicker">LOOK <span className="al-kicker-note">· tap to change</span></p>
          <div className="al-looks">{p.look.items.map(it => <button key={it.key} type="button" className="al-look" onClick={() => setLook(it.key)} aria-haspopup="dialog" aria-label={`${it.label}: ${it.value}. Change`}>
            <span className="al-look-th" aria-hidden="true">{it.thumb}</span><strong>{it.label}</strong><small>{it.value}</small>
          </button>)}</div>
        </> : p.after && <>
          <p className="al-kicker">YOUR STYLE &amp; OPTIONS</p>
          <div className="al-after">{p.after}</div>
        </>}
      </div>
    </div>

    <div className={`al-bar${bar ? " show" : ""}`} aria-hidden={!bar}>
      <button type="button" className="al-round small" onClick={p.onBack} aria-label="Back" tabIndex={bar ? 0 : -1}><Ico d="back" size={20} /></button>
      <b>{p.game}</b>
      {p.rules && <button type="button" className="al-round small" onClick={() => setRules(true)} aria-label="How to play" tabIndex={bar ? 0 : -1}><Ico d="help" size={20} /></button>}
    </div>

    <div className="al-foot">
      <button type="button" className="al-play" disabled={play.busy} onClick={play.go}>
        <Ico d="play" size={24} />{play.label.toUpperCase()}
      </button>
    </div>

    {look && p.look && <div className="al-sheet-scrim" role="presentation" onClick={() => setLook(null)}>
      <div className={`al-sheet${p.look.dark ? " al-sheet-dark" : ""}`} role="dialog" aria-modal="true" aria-labelledby="al-look-t" onClick={e => e.stopPropagation()}>
        <div className="al-sheet-head"><h2 id="al-look-t">{p.look.items.find(it => it.key === look)?.label ?? "Look"}</h2>
          <button type="button" className="al-round small" onClick={() => setLook(null)} aria-label="Done" autoFocus><Ico d="close" size={20} /></button></div>
        <div className="al-sheet-body">{typeof p.look.content === "function" ? p.look.content(look) : p.look.content}</div>
      </div>
    </div>}

    {rules && p.rules && <div className="al-sheet-scrim" role="presentation" onClick={() => setRules(false)}>
      <div className="al-sheet" role="dialog" aria-modal="true" aria-labelledby="al-rules-t" onClick={e => e.stopPropagation()}>
        <div className="al-sheet-head"><h2 id="al-rules-t">How to play {p.game}</h2>
          <button type="button" className="al-round small" onClick={() => setRules(false)} aria-label="Close" autoFocus><Ico d="close" size={20} /></button></div>
        <div className="al-sheet-body">{p.rules}</div>
      </div>
    </div>}
  </section>;
}
