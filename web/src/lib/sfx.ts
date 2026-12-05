/* Recorded game sounds (public/rc-sfx.js). sfx() returns false when the sound isn't loaded yet, so the caller can
   play its older generated sound instead. uiSfx() is for app-wide sounds and follows Settings › Sound. */
type Opts = { vol?: number; delay?: number; rate?: number };
type Player = { play: (n: string, o?: Opts) => boolean; ui: (n: string, o?: Opts) => boolean };
const player = (): Player | undefined => (window as unknown as { rcSfx?: Player }).rcSfx;
export const sfx = (name: string, o?: Opts): boolean => { try { return !!player()?.play(name, o); } catch { return false; } };
export const uiSfx = (name: string, o?: Opts): boolean => { try { return !!player()?.ui(name, o); } catch { return false; } };
