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

/* The people avatars by group: grown-ups and kids, for each gender */
export const PEOPLE_GROUPS: Record<"male" | "female", { adults: string[]; kids: string[] }> = {
  male: { adults: ["p0", "p1", "p2", "p6"], kids: ["p7", "p8", "p9", "p10"] },
  female: { adults: ["p3", "p5", "p11", "p13"], kids: ["p4", "p12", "p14"] },
};

/** Bottom sheet to pick an avatar: People (Male or Female, each with Adults and Kids) and Animals, plus "No avatar". */
export function AvatarPicker({ onClose, name }: { onClose: () => void; name?: string }) {
  const mine = useMyAvatar(), gender = useMyGender();
  const [pick, setPick] = useState(mine);
  const [tab, setTab] = useState<"people" | "animals">(mine.startsWith("a") ? "animals" : "people");
  const groupOf = (id: string) => (PEOPLE_GROUPS.female.adults.includes(id) || PEOPLE_GROUPS.female.kids.includes(id) ? "female" : PEOPLE_GROUPS.male.adults.includes(id) || PEOPLE_GROUPS.male.kids.includes(id) ? "male" : null);
  const [sex, setSex] = useState<"male" | "female">(groupOf(mine) ?? (gender === "female" ? "female" : "male"));
  const byId = new Map(avatarList().map(x => [x.id, x]));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const opt = (id: string, label?: string) => <button key={id} type="button" className={`rx-avopt${pick === id ? " on" : ""}`} aria-pressed={pick === id} onClick={() => setPick(id)}>
    <Avatar id={id} size={64} name={name} /><span>{label ?? byId.get(id)?.name ?? ""}</span>
  </button>;
  return <div className="rx-scrim rx-scrim-sheet" role="presentation" onClick={onClose}>
    <div className="rx-avsheet" role="dialog" aria-modal="true" aria-labelledby="rx-av-t" onClick={e => e.stopPropagation()}>
      <span className="rx-grab" aria-hidden="true" />
      <h2 id="rx-av-t">Choose your avatar</h2>
      <div className="rx-avtabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "people"} className={tab === "people" ? "on" : ""} onClick={() => setTab("people")}>People</button>
        <button type="button" role="tab" aria-selected={tab === "animals"} className={tab === "animals" ? "on" : ""} onClick={() => setTab("animals")}>Animals</button>
      </div>
      <div className="rx-avbody">
        {tab === "people" ? <>
          <div className="rx-avsex" role="radiogroup" aria-label="Male or female avatars">
            {(["male", "female"] as const).map(g => <button key={g} type="button" role="radio" aria-checked={sex === g} className={sex === g ? "on" : ""} onClick={() => setSex(g)}>{g === "male" ? "Male" : "Female"}</button>)}
          </div>
          <h3 className="rx-avrow-h">Adults</h3>
          <div className="rx-avgrid">{PEOPLE_GROUPS[sex].adults.map(id => opt(id))}</div>
          <h3 className="rx-avrow-h">Kids</h3>
          <div className="rx-avgrid">{PEOPLE_GROUPS[sex].kids.map(id => opt(id))}</div>
        </> : <div className="rx-avgrid">{avatarList().filter(x => x.kind === "animal").map(x => opt(x.id))}</div>}
        <div className="rx-avgrid rx-avnone">{opt(NO_AVATAR, "No avatar")}</div>
      </div>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { setMyAvatar(pick); onClose(); }}>SAVE</button>
    </div>
  </div>;
}
