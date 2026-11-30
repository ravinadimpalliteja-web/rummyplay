/* The Ambaro coin: a gold beaded rim, a maroon enamel centre and a pink lotus raised in 3D (design "A · Royal enamel").
   One image for every coin in the app (public/brand/coin.webp, 192px), so it looks the same everywhere and costs nothing
   to draw. The plain-HTML games use the same file (public/rc-rewards.js, Word Puzzle). */
export const COIN_SRC = "/brand/coin.webp";
export const Coin = ({ size = 22 }: { size?: number }) =>
  <img className="rx-coin" src={COIN_SRC} width={size} height={size} alt="" aria-hidden="true" draggable={false} decoding="async" />;
