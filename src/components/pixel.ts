// Shared pixel-art tools: the pixel size, the palette, ordered dithering, a sparkle sprite, and
// where the galaxy sits.

// Every canvas is drawn at low resolution and scaled up, so one art pixel is this many CSS pixels.
export const PX = 3;

// The palette, dark to light: deep space, purples, blues and magentas.
export const C = {
  space: "#0b0820",
  dust1: "#130d2c",
  dust2: "#1b1340",
  dust3: "#251852",
  purple1: "#2a1f5c",
  purple2: "#3b2d7f",
  purple3: "#4a2470",
  violet: "#7a2a8a",
  blue1: "#2b3f8f",
  blue2: "#3d5fc4",
  blue3: "#6f8fe0",
  ice: "#a9c8f5",
  white: "#e8f2ff",
  magenta1: "#b5258f",
  magenta2: "#d943ad",
  pink: "#f07ad8",
  blush: "#fbd3f5",
  planet: "#0d0a24",
  planet2: "#161240",
  // The sun at the start of the opening
  sun1: "#fff7dc",
  sun2: "#ffe28a",
  sun3: "#ffb54d",
  sun4: "#ff7f4a",
  sun5: "#e0445e",
} as const;

// Colors packed for writing straight into ImageData (little-endian ABGR).
export function pack(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}
export const P = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, pack(v)])) as Record<keyof typeof C, number>;

// A 4x4 Bayer matrix: the classic ordered-dither pattern, as thresholds between 0 and 1.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export function bayer(x: number, y: number) {
  return BAYER[(y & 3) * 4 + (x & 3)];
}

// A low-resolution frame to draw into, pixel by pixel.
export type Frame = { buf: Uint32Array; w: number; h: number };
export function set(f: Frame, x: number, y: number, color: number) {
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  f.buf[y * f.w + x] = color;
}

// A four-pointed sparkle like the ones in pixel-art skies. `arm` is how far its points reach;
// `alpha` (0 to 1) fades it out by dithering.
export function sparkle(f: Frame, x: number, y: number, arm: number, alpha = 1) {
  const put = (dx: number, dy: number, color: number) => {
    if (alpha >= 1 || bayer(x + dx, y + dy) < alpha) set(f, x + dx, y + dy, color);
  };
  // A faint dithered glow around it
  const glow = arm + 2;
  for (let dy = -glow; dy <= glow; dy++) {
    for (let dx = -glow; dx <= glow; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d > 1 && d <= glow && bayer(x + dx, y + dy) < 0.4 * (1 - d / (glow + 1))) put(dx, dy, P.blue1);
    }
  }
  const arms = [P.ice, P.blue3, P.blue2, P.blue1];
  for (let i = 2; i <= arm + 1; i++) {
    const color = arms[Math.min(arms.length - 1, Math.floor(((i - 2) / Math.max(1, arm)) * arms.length))];
    put(i, 0, color);
    put(-i, 0, color);
    put(0, i, color);
    put(0, -i, color);
  }
  if (arm >= 2) {
    put(1, 1, P.blue3);
    put(-1, 1, P.blue3);
    put(1, -1, P.blue3);
    put(-1, -1, P.blue3);
  }
  put(0, 0, P.white);
  put(1, 0, P.white);
  put(-1, 0, P.white);
  put(0, 1, P.white);
  put(0, -1, P.white);
}

// Where the galaxy sits on the home screen (CSS pixels, at the top of the page): high and off to
// one side on wide screens, centered on phones. The trail's dot is born in its core.
export function galaxyHome(width: number, height: number) {
  const wide = width >= 768;
  return { x: width * (wide ? 0.62 : 0.5), y: height * (wide ? 0.33 : 0.3), radius: Math.min(width * (wide ? 0.4 : 0.48), height * 0.5) };
}

// Where the opening's sun is on screen (viewport CSS pixels). It becomes the trail's dot.
export const sunSpot = { x: 0, y: 0, known: false };
