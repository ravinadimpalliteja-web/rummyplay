/* Avatars in the React app. The drawings live in /rc-avatars.js (shared with the EKAH and Chess pages), loaded by
   index.html before the app starts. */
import { useEffect, useState } from "react";

type AvatarApi = {
  list: { id: string; name: string; kind: "male" | "female" | "animal"; animal?: string }[];
  svg: (id: string, size: number, name?: string) => string;
  mine: () => string;
  setMine: (id: string) => void;
  valid: (id: unknown) => boolean;
  gender: () => Gender | null;
  setGender: (g: Gender) => void;
};
export type Gender = "male" | "female" | "other";
/** "No avatar": the player's initial on a plain disc. */
export const NO_AVATAR = "n0";
declare global { interface Window { rcAvatars?: AvatarApi } }

const api = (): AvatarApi | null => (typeof window !== "undefined" && window.rcAvatars) || null;

export const avatarList = () => api()?.list ?? [];
export const myAvatarId = () => api()?.mine() ?? "a0";
export const setMyAvatar = (id: string) => api()?.setMine(id);
export const isAvatarId = (id: unknown): id is string => !!api()?.valid(id);

export const myGender = (): Gender | null => api()?.gender() ?? null;
export const setMyGender = (g: Gender) => api()?.setGender(g);
/** This player's gender (null until they choose); updates when it changes anywhere in the app. */
export function useMyGender(): Gender | null {
  const [g, setG] = useState(myGender);
  useEffect(() => {
    const on = () => setG(myGender());
    window.addEventListener("rc-gender", on);
    return () => window.removeEventListener("rc-gender", on);
  }, []);
  return g;
}
export const GENDERS: { id: Gender; label: string; icon: string }[] = [{ id: "male", label: "Male", icon: "👨" }, { id: "female", label: "Female", icon: "👩" }, { id: "other", label: "Other", icon: "🧑" }];
/** Male, Female, Other as three big buttons. */
export function GenderChips({ value, onPick, required }: { value: Gender | null; onPick: (g: Gender) => void; required?: boolean }) {
  return <div className={`rx-gen${required && !value ? " need" : ""}`} role="radiogroup" aria-label="Your gender">
    {GENDERS.map(g => <button key={g.id} type="button" role="radio" aria-checked={value === g.id} className={value === g.id ? "on" : ""} onClick={() => onPick(g.id)}><i aria-hidden="true">{g.icon}</i>{g.label}</button>)}
  </div>;
}
/** People avatars of the player's gender first (Male: Raja, Veer, Kabir; Female: Meera, Ananya, Tara). */
export function sortPeople<T extends { kind: string }>(list: T[], g: Gender | null): T[] {
  if (g !== "male" && g !== "female") return list;
  return [...list].sort((a, b) => (a.kind === g ? 0 : 1) - (b.kind === g ? 0 : 1));
}

/** This player's avatar id; updates when they pick a new one anywhere in the app. */
export function useMyAvatar(): string {
  const [id, setId] = useState(myAvatarId);
  useEffect(() => {
    const on = (e: Event) => setId((e as CustomEvent<string>).detail || myAvatarId());
    window.addEventListener("rc-avatar", on);
    return () => window.removeEventListener("rc-avatar", on);
  }, []);
  return id;
}

/** A round avatar badge. Falls back to the first letter of `name` if the drawings didn't load. */
export function Avatar({ id, size = 44, name, className }: { id?: string | null; size?: number; name?: string; className?: string }) {
  const a = api();
  if (!a) return <span className={`av-fallback ${className ?? ""}`} style={{ width: size, height: size }} aria-hidden="true">{(name ?? "?").slice(0, 1).toUpperCase()}</span>;
  // The SVG markup comes from our own static file (no user input), so injecting it is safe.
  return <span className={`av ${className ?? ""}`} style={{ width: size, height: size, lineHeight: 0, display: "inline-block" }} aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: a.svg(id && a.valid(id) ? id : a.mine(), size, name) }} />;
}

/** Bottom sheet to pick an avatar: two tabs, People (your gender first) and Animals, with "No avatar" first in both. */
export function AvatarPicker({ onClose, name }: { onClose: () => void; name?: string }) {
  const mine = useMyAvatar(), gender = useMyGender();
  const [pick, setPick] = useState(mine);
  const [tab, setTab] = useState<"people" | "animals">(mine.startsWith("a") ? "animals" : "people");
  const list = [{ id: NO_AVATAR, name: "No avatar", kind: "none" }, ...sortPeople(avatarList().filter(x => (tab === "animals") === (x.kind === "animal")), gender)];
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return <div className="rx-scrim rx-scrim-sheet" role="presentation" onClick={onClose}>
    <div className="rx-avsheet" role="dialog" aria-modal="true" aria-labelledby="rx-av-t" onClick={e => e.stopPropagation()}>
      <span className="rx-grab" aria-hidden="true" />
      <h2 id="rx-av-t">Choose your avatar</h2>
      <div className="rx-avtabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "people"} className={tab === "people" ? "on" : ""} onClick={() => setTab("people")}>People</button>
        <button type="button" role="tab" aria-selected={tab === "animals"} className={tab === "animals" ? "on" : ""} onClick={() => setTab("animals")}>Animals</button>
      </div>
      <div className="rx-avgrid">
        {list.map(x => <button key={x.id} type="button" className={`rx-avopt${pick === x.id ? " on" : ""}`} aria-pressed={pick === x.id} onClick={() => setPick(x.id)}>
          <Avatar id={x.id} size={68} name={name} /><span>{x.name}</span>
        </button>)}
      </div>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { setMyAvatar(pick); onClose(); }}>SAVE</button>
    </div>
  </div>;
}
