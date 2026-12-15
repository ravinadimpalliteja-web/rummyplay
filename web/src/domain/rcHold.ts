import { useEffect, useState } from "react";
/* After a server update the room waits for players who are reconnecting (rc-chat.js rcHold shows the strip). Their
   name cards say "Reconnecting" instead of "Away". */
type Hold = { waiting: (name: string) => boolean };
export const isReconnecting = (name: string | undefined): boolean =>
  !!name && !!(window as unknown as { rcHold?: Hold }).rcHold?.waiting(name);
/** Re-renders the caller when the list of reconnecting players changes. */
export function useRcHold(): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    window.addEventListener("rc-hold", f);
    return () => window.removeEventListener("rc-hold", f);
  }, []);
}
