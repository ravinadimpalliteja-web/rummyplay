/* Ludo and Snakes & Ladders in the app: the game opens in a full-screen layer that slides in over Home (Snakes fades
   in, so its board canvas measures its final place), and slides away again on Back. Home stays open underneath,
   exactly as it was, the same as the game layer EKAH, Chess, Sudoku and Word Puzzle open in (public/app-mode.js).
   The layer is its own .app-shell with a <main>, so the games' full-screen styles (.app-shell:has(.ld-screen) …)
   apply to it and never to Home. When it closes it tells Home (rc:layer-closed) to count the games just played. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./slide-layer.css";

export function SlideLayer({ show, fade, children }: { show: boolean; fade?: boolean; children: ReactNode }) {
  const last = useRef<ReactNode>(null);
  if (show) last.current = children;
  const [mounted, setMounted] = useState(show), [shown, setShown] = useState(false);
  useEffect(() => {
    if (show) {
      setMounted(true);
      let b = 0;
      const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShown(true)); });
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }
    setShown(false);
    const t = window.setTimeout(() => {
      setMounted(false);
      window.dispatchEvent(new CustomEvent("rc:layer-closed"));
    }, 290);
    return () => window.clearTimeout(t);
  }, [show]);
  if (!mounted) return null;
  return createPortal(<div className={`app-shell theme-ivory rc-gl${fade ? " fade" : ""}${shown ? " in" : ""}`}>
    <main>{show ? children : last.current}</main>
  </div>, document.body);
}
