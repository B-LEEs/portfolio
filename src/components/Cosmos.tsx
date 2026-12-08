"use client";

import { useEffect, useRef } from "react";
import { P, PX, bayer, galaxyHome, set, sparkle, type Frame } from "./pixel";

// The universe behind the page, drawn as pixel art: a dithered spiral galaxy turning above the
// home screen, drifting nebula dust, twinkling stars and sparkles, shooting stars streaking down
// the sky, and a planet with a glowing rim that rises at the bottom of the page.
//
// On load, like a loading screen: the view starts deep inside the galaxy's glowing core and zooms
// out until the whole galaxy settles into place among the stars; then the page fades in and the
// trail's dot drifts out of the core. The page can't be scrolled until it's over (see
// globals.css). The layout's inline script decides beforehand whether it plays (not with reduced
// motion, or when the link points into the page).

type Star = { x: number; y: number; layer: number; base: number; phase: number; speed: number; pink: boolean };
type Spark = { x: number; y: number; phase: number; speed: number };
type Meteor = { x: number; y: number; speed: number; len: number; age: number; life: number };

const LAYERS = [
  { density: 0.00018, drift: 0.02, flow: 2 },
  { density: 0.00007, drift: 0.06, flow: 4 },
  { density: 0.000018, drift: 0.12, flow: 7 },
];

// The opening's timeline, in milliseconds.
const ZOOM = 2700; // the zoom out has finished; the page starts fading in
const END = 3300; // scrolling is allowed
const ZOOM_FROM = 14; // how far into the core the view starts

// The galaxy, as a face-on density map computed once (in units of its radius, -EXTENT..EXTENT).
const TEX = 320;
const EXTENT = 1.2;
const TILT = -0.42;
const FLAT = 0.42;

// Galaxy colors, dark to light: blue-violet in the arms, magenta toward the core.
const OUTER = [0, P.dust3, P.purple1, P.purple2, P.blue2, P.blue3, P.ice, P.white];
const INNER = [0, P.purple1, P.purple3, P.violet, P.magenta1, P.magenta2, P.pink, P.blush];
const LEVELS = [0.07, 0.14, 0.23, 0.35, 0.49, 0.67, 0.9];
const STAR = [P.purple2, P.blue3, P.ice, P.white];
const STAR_PINK = [P.violet, P.magenta2, P.pink, P.blush];
const METEOR = [P.white, P.white, P.ice, P.ice, P.blue3, P.blue3, P.blue2, P.blue1];
const DIR = { x: -0.55, y: 0.835 }; // shooting stars fall from the upper right to the lower left

export function Cosmos() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const galaxy = makeGalaxy();
    let width = 0;
    let height = 0;
    let frame: Frame = { buf: new Uint32Array(0), w: 0, h: 0 };
    let image: ImageData | null = null;
    let stars: Star[] = [];
    let sparks: Spark[] = [];
    let nebula = new Float32Array(0);
    let nw = 0;
    const meteors: Meteor[] = [];
    let nextMeteor = 1500;
    let raf = 0;
    let last = 0;

    let intro = root.dataset.intro === "playing";
    let introStart = 0;
    if (intro) window.scrollTo(0, 0);

    const build = () => {
      const keep = stars.length > 0 && window.innerWidth === width;
      width = window.innerWidth;
      height = window.innerHeight;
      const w = Math.ceil(width / PX);
      const h = Math.ceil(height / PX);
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w * PX}px`;
      canvas.style.height = `${h * PX}px`;
      image = ctx.createImageData(w, h);
      frame = { buf: new Uint32Array(image.data.buffer), w, h };
      nebula = makeNebula(w + 48, h + 48);
      nw = w + 48;
      if (keep) return;
      stars = LAYERS.flatMap(({ density }, layer) =>
        Array.from({ length: Math.round(width * Math.max(height, 700) * density) }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          layer,
          base: 0.2 + Math.random() * 0.8,
          phase: Math.random() * Math.PI * 2,
          speed: 0.5 + Math.random() * 1.5,
          pink: Math.random() < 0.08,
        })),
      );
      sparks = Array.from({ length: Math.max(5, Math.round((width * height) / 110000)) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.2,
      }));
    };

    const draw = (time: number) => {
      const dt = last ? Math.min(50, time - last) : 0;
      last = time;
      if (intro && !introStart) introStart = time;
      const t = intro ? time - introStart : Infinity;
      if (intro && t >= ZOOM && root.dataset.intro === "playing") root.dataset.intro = "ready";
      if (intro && t >= END) {
        intro = false;
        root.dataset.intro = "done";
      }
      const playing = intro && t < ZOOM;
      // 0 = deep inside the core, 1 = the galaxy at home among the stars.
      const k = playing ? easeInOutCubic(t / ZOOM) : 1;
      const zoom = Math.exp(Math.log(ZOOM_FROM) * (1 - k));
      const secs = reduce ? 0 : time / 1000;
      const scroll = window.scrollY;
      const { buf, w, h } = frame;

      // Where the galaxy is: its home spot (scrolling away a little slower than the page), or,
      // while zooming, sliding there from the middle of the screen.
      const home = galaxyHome(width, height);
      const gx = (width / 2 + (home.x - width / 2) * k) / PX;
      const gy = (height / 2 + (home.y - height / 2) * k - scroll * 0.7) / PX;
      const radius = (home.radius / PX) * zoom;
      const turn = secs * 0.05 + (1 - k) * 3;

      buf.fill(P.space);
      drawNebula(frame, nebula, nw, secs, k);
      drawPlanet(frame, width, height, scroll);

      // Stars: flowing slowly sideways, drifting with the scroll, twinkling. While zooming out
      // they stream inward toward the galaxy, as if the view were flying backwards.
      const spread = 1 + (zoom - 1) * 0.12;
      for (const s of stars) {
        const { drift, flow } = LAYERS[s.layer];
        let x = mod(s.x + secs * flow, width) / PX;
        let y = mod(s.y - scroll * drift, height) / PX;
        if (playing) {
          const fly = spread * (1 + s.layer * 0.15 * (spread - 1));
          x = gx + (x - gx) * fly;
          y = gy + (y - gy) * fly;
          if (bayer(x | 0, y | 0) > k * 1.3) continue;
        }
        const level = Math.max(0, Math.min(3, Math.round(s.base * 3 + Math.sin(s.phase + secs * s.speed) * 0.9 - 0.3)));
        const ramp = s.pink ? STAR_PINK : STAR;
        set(frame, x | 0, y | 0, ramp[level]);
        if (s.layer === 2 && level >= 2) {
          const dim = ramp[level - 2];
          set(frame, (x | 0) + 1, y | 0, dim);
          set(frame, (x | 0) - 1, y | 0, dim);
          set(frame, x | 0, (y | 0) + 1, dim);
          set(frame, x | 0, (y | 0) - 1, dim);
        }
      }
      for (const s of sparks) {
        let x = mod(s.x + secs * 3, width) / PX;
        let y = mod(s.y - scroll * 0.08, height) / PX;
        if (playing) {
          x = gx + (x - gx) * spread;
          y = gy + (y - gy) * spread;
        }
        const pulse = 0.5 + 0.5 * Math.sin(s.phase + secs * s.speed);
        sparkle(frame, x | 0, y | 0, Math.round(pulse * 3), playing ? k : 1);
      }

      drawGalaxy(frame, galaxy, gx, gy, radius, turn);

      // Shooting stars, a few at a time once the opening is over.
      if (!reduce && !playing) {
        nextMeteor -= dt;
        if (nextMeteor <= 0) {
          nextMeteor = 900 + Math.random() * 2600;
          meteors.push({
            x: (0.25 + Math.random() * 1.0) * w,
            y: (-0.15 + Math.random() * 0.6) * h,
            speed: (0.25 + Math.random() * 0.15) / PX,
            len: 12 + Math.round(Math.random() * 20),
            age: 0,
            life: 900 + Math.random() * 700,
          });
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          m.age += dt;
          m.x += DIR.x * m.speed * dt;
          m.y += DIR.y * m.speed * dt;
          const life = m.age / m.life;
          if (life >= 1) {
            meteors.splice(i, 1);
            continue;
          }
          const fade = Math.sin(Math.PI * life);
          for (let j = 0; j <= m.len; j++) {
            const x = Math.round(m.x - DIR.x * j);
            const y = Math.round(m.y - DIR.y * j);
            const tail = j / m.len;
            if (bayer(x, y) > fade * (1 - tail * 0.85)) continue;
            set(frame, x, y, METEOR[Math.min(METEOR.length - 1, Math.floor(tail * METEOR.length))]);
          }
        }
      }

      if (image) ctx.putImageData(image, 0, 0);
    };

    const loop = (time: number) => {
      draw(time);
      raf = requestAnimationFrame(loop);
    };
    const onResize = () => {
      build();
      draw(performance.now());
    };

    build();
    raf = requestAnimationFrame(loop);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--background)]">
      <canvas ref={canvasRef} className="pixelated absolute left-0 top-0" />
    </div>
  );
}

// The galaxy's density, face-on: two arms winding out from a bright core. Computed once; drawing
// it each frame is then just a rotation and a lookup per pixel.
function makeGalaxy() {
  const tex = new Float32Array(TEX * TEX);
  for (let y = 0; y < TEX; y++) {
    const v = ((y + 0.5) / TEX) * 2 * EXTENT - EXTENT;
    for (let x = 0; x < TEX; x++) {
      const u = ((x + 0.5) / TEX) * 2 * EXTENT - EXTENT;
      const r = Math.sqrt(u * u + v * v);
      if (r > 1.15) continue;
      let arms = 0.5 + 0.5 * Math.cos(2 * Math.atan2(v, u) + 5 * Math.log(r + 0.04));
      arms = arms * arms * Math.sqrt(arms);
      const fade = r < 0.72 ? 1 : Math.max(0, 1 - (r - 0.72) / 0.43);
      tex[y * TEX + x] =
        1.3 * Math.exp((-r * r) / 0.008) +
        0.5 * Math.exp((-r * r) / 0.05) +
        (0.1 + 1.2 * arms) * Math.exp(-r * 1.5) * fade +
        0.1 * fade;
    }
  }
  return tex;
}

// Draw the galaxy seen at a tilt, centered at (cx, cy) with the given radius (art pixels),
// turned by `turn`, dithered into the palette.
function drawGalaxy(f: Frame, tex: Float32Array, cx: number, cy: number, radius: number, turn: number) {
  const cosT = Math.cos(TILT);
  const sinT = Math.sin(TILT);
  const cosR = Math.cos(turn);
  const sinR = Math.sin(turn);
  const reach = radius * 1.15;
  const hw = reach * Math.sqrt(cosT * cosT + FLAT * FLAT * sinT * sinT);
  const hh = reach * Math.sqrt(sinT * sinT + FLAT * FLAT * cosT * cosT);
  const x0 = Math.max(0, Math.floor(cx - hw));
  const x1 = Math.min(f.w - 1, Math.ceil(cx + hw));
  const y0 = Math.max(0, Math.floor(cy - hh));
  const y1 = Math.min(f.h - 1, Math.ceil(cy + hh));
  const scale = TEX / (2 * EXTENT);
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      // Undo the tilt, then the squash, then the size: now in units of the galaxy's radius.
      const a = (dx * cosT + dy * sinT) / radius;
      const b = (-dx * sinT + dy * cosT) / FLAT / radius;
      const r2 = a * a + b * b;
      if (r2 > 1.3225) continue;
      // Undo the spin, and look the density up (bilinear, so zoomed-in views stay smooth).
      const u = (a * cosR + b * sinR + EXTENT) * scale - 0.5;
      const v = (-a * sinR + b * cosR + EXTENT) * scale - 0.5;
      const ix = Math.floor(u);
      const iy = Math.floor(v);
      if (ix < 0 || iy < 0 || ix >= TEX - 1 || iy >= TEX - 1) continue;
      const fx = u - ix;
      const fy = v - iy;
      const i = iy * TEX + ix;
      const top = tex[i] + (tex[i + 1] - tex[i]) * fx;
      const bottom = tex[i + TEX] + (tex[i + TEX + 1] - tex[i + TEX]) * fx;
      const density = top + (bottom - top) * fy;
      const d = bayer(x, y);
      const level = density + (d - 0.5) * 0.16;
      let n = 0;
      while (n < LEVELS.length && level > LEVELS[n]) n++;
      if (!n) continue;
      const inner = 0.3 + (d - 0.5) * 0.14;
      f.buf[y * f.w + x] = (r2 < inner * inner ? INNER : OUTER)[n];
    }
  }
}

// A big planet at the very bottom of the page, lit from above, with a bright rim and a glowing atmosphere.
function drawPlanet(f: Frame, width: number, height: number, scroll: number) {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - height);
  const R = Math.max(width * 0.75, 420);
  const cyCss = height + R * 0.8 + (maxScroll - scroll) * 0.55;
  const glow = 12;
  const r = R / PX;
  const cx = width / 2 / PX;
  const cy = cyCss / PX;
  const top = Math.max(0, Math.floor(cy - r - glow));
  if (top >= f.h) return;
  for (let y = top; y < f.h; y++) {
    const dy = y - cy;
    // Only the columns this row of the planet (and its glow) covers
    const half = Math.sqrt(Math.max(0, (r + glow) * (r + glow) - dy * dy));
    const xa = Math.max(0, Math.floor(cx - half));
    const xb = Math.min(f.w - 1, Math.ceil(cx + half));
    for (let x = xa; x <= xb; x++) {
      const dx = x - cx;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > r + glow) continue;
      const lit = Math.max(0, -dy / d); // 1 at the top of the planet
      const b = bayer(x, y);
      let color = 0;
      if (d <= r) {
        const edge = r - d;
        if (edge < 1.5 && lit > 0.15) color = P.white;
        else if (edge < 3 && lit > 0.1) color = b < lit ? P.ice : P.blue3;
        else if (edge < 9 && b < lit * (1 - edge / 9) * 1.2) color = P.blue1;
        else if (edge < 22 && b < lit * (1 - edge / 22) * 0.8) color = P.planet2;
        else color = P.planet;
      } else {
        const k = (1 - (d - r) / glow) * (0.25 + 0.75 * lit);
        if (b < k * 0.85) color = k > 0.55 ? P.blue2 : P.blue1;
      }
      if (color) f.buf[y * f.w + x] = color;
    }
  }
}

// Faint dust clouds, slowly drifting and shimmering at their edges.
function drawNebula(f: Frame, nebula: Float32Array, nw: number, secs: number, shown: number) {
  const ox = 24 + Math.round(20 * Math.sin(secs / 37));
  const oy = 24 + Math.round(20 * Math.cos(secs / 51));
  const breathe = 0.05 * Math.sin(secs * 0.35) - (1 - shown) * 0.8;
  if (breathe < -0.45) return;
  for (let y = 0; y < f.h; y++) {
    const row = (y + oy) * nw + ox;
    for (let x = 0; x < f.w; x++) {
      const v = nebula[row + x] + breathe + (bayer(x, y) - 0.5) * 0.1;
      if (v < 0.6) continue;
      f.buf[y * f.w + x] = v < 0.7 ? P.dust1 : v < 0.79 ? P.dust2 : P.dust3;
    }
  }
}

function makeNebula(w: number, h: number) {
  const out = new Float32Array(w * h);
  const octave = (cell: number, weight: number) => {
    const gw = Math.ceil(w / cell) + 2;
    const gh = Math.ceil(h / cell) + 2;
    const grid = Float32Array.from({ length: gw * gh }, () => Math.random());
    for (let y = 0; y < h; y++) {
      const gy = y / cell;
      const y0 = Math.floor(gy);
      const ty = smooth(gy - y0);
      for (let x = 0; x < w; x++) {
        const gx = x / cell;
        const x0 = Math.floor(gx);
        const tx = smooth(gx - x0);
        const a = grid[y0 * gw + x0] + (grid[y0 * gw + x0 + 1] - grid[y0 * gw + x0]) * tx;
        const b = grid[(y0 + 1) * gw + x0] + (grid[(y0 + 1) * gw + x0 + 1] - grid[(y0 + 1) * gw + x0]) * tx;
        out[y * w + x] += (a + (b - a) * ty) * weight;
      }
    }
  };
  octave(64, 0.55);
  octave(26, 0.3);
  octave(10, 0.15);
  return out;
}

function mod(a: number, n: number) {
  return ((a % n) + n) % n;
}
function smooth(x: number) {
  return x * x * (3 - 2 * x);
}
function easeInOutCubic(x: number) {
  const k = Math.min(1, Math.max(0, x));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}
