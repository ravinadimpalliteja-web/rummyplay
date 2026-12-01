/* The computer characters (public/rc-characters.js): names, faces and what they say at the table. React games use this
   wrapper; EKAH and Chess use window.rcCharacters directly. */
export type CharMoment = "cutYou" | "cutBy" | "youSix" | "theirSix" | "nearHome" | "theirHome" | "youHome" | "youWin" | "theyWin" | "ladder" | "snake" | "youSnake";
type Line = { text?: string; sticker?: string };
type Api = {
  list: { key: string; name: string; av: string; level: string; role: string }[];
  byName: (n: string) => { key: string; name: string; av: string; level: string; role: string } | null;
  pick: (n: number, level?: string) => string[];
  say: (name: string, event: CharMoment, force?: boolean) => Line | null;
  mode: () => "lively" | "quiet" | "off";
  setMode: (m: "lively" | "quiet" | "off") => void;
};
declare global { interface Window { rcCharacters?: Api } }
const api = (): Api | null => (typeof window !== "undefined" && window.rcCharacters) || null;

const FALLBACK = ["Meera", "Kabir", "Kapi"];
/** n computer players for a new game. */
export const pickCharacters = (n: number): string[] => api()?.pick(n) ?? FALLBACK.slice(0, n);
/** The avatar of a computer character, or null for an old saved name. */
export const characterAvatar = (name: string): string | null => api()?.byName(name)?.av ?? null;
export const characterRole = (name: string): string | null => api()?.byName(name)?.role ?? null;
/** What that character says at this moment (or null: they don't always talk; chatter can be off). */
export const characterSays = (name: string, event: CharMoment, force = false): Line | null => api()?.say(name, event, force) ?? null;
export const chatterMode = () => api()?.mode() ?? "lively";
export const setChatterMode = (m: "lively" | "quiet" | "off") => api()?.setMode(m);
