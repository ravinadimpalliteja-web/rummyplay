/* Game speed for Ludo and Snakes & Ladders: Normal or Fast (computer turns and token moves about twice as quick).
   One setting for both games, kept on this device: localStorage rc-game-speed = "fast". "Less motion" (src/lib/motion.ts)
   is quicker still and wins when both are on. */
const KEY = "rc-game-speed";
export function fastGame(): boolean { try { return window.localStorage.getItem(KEY) === "fast"; } catch { return false; } }
export function setFastGame(on: boolean) { try { if (on) window.localStorage.setItem(KEY, "fast"); else window.localStorage.removeItem(KEY); } catch { /* storage off */ } }
/** How long things take, as a share of normal: Less motion 0.3, Fast 0.55, Normal 1. */
export const paceFor = (reduced: boolean) => (reduced ? 0.3 : fastGame() ? 0.55 : 1);
