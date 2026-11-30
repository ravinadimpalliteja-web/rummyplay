/* An icon from the Ambaro icon set (public/rc-icons.js, loaded by index.html): Meenakari enamel for wins and rewards
   (flame, lock, unlock, trophy, medal1-3, crown, tick, star), gold lines for controls (eye, eyeoff, cross, dice, bot),
   chess kings (kingw, kingb). */
type Name = "flame" | "lock" | "unlock" | "trophy" | "medal1" | "medal2" | "medal3" | "crown" | "tick" | "star" | "eye" | "eyeoff" | "cross" | "dice" | "bot" | "kingw" | "kingb";
export function AmbaroIcon({ name, size = 18 }: { name: Name; size?: number }) {
  const f = (window as unknown as { rcIcon?: (n: string, s: number) => string }).rcIcon;
  return <span className="rci-wrap" style={{ display: "inline-flex", verticalAlign: "-.2em" }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: f ? f(name, size) : "" }} />;
}
