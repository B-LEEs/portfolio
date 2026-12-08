"use client";

import { useEffect, useRef } from "react";
import { P, PX, bayer, set, sparkle, trailTip, type Frame } from "./pixel";

// The universe behind the page, drawn as pixel art: a dithered spiral galaxy turning above the
// home screen, drifting nebula dust, twinkling stars and sparkles, shooting stars streaking down
// the sky, and a planet with a glowing rim that rises at the bottom of the page.
//
// On load, like a loading screen: the sky is dark, a point of light gathers, then bursts, and the
// universe flies out from it, leaving the glowing dot the trail starts from. The page can't be
// scrolled until it's over (see globals.css). The layout's inline script decides beforehand
// whether it plays (not with reduced motion, or when the link points into the page).

type Star = { x: number; y: number; layer: number; base: number; phase: number; speed: number; pink: boolean };
type Spark = { x: number; y: number; phase: number; speed: number };
type Meteor = { x: number; y: number; speed: number; len: number; age: number; life: number };
type Point = { x: number; y: number };

const LAYERS = [
  { density: 0.00018, drift: 0.02, flow: 2 },
  { density: 0.00007, drift: 0.06, flow: 4 },
  { density: 0.000018, drift: 0.12, flow: 7 },
];

// The opening's timeline, in milliseconds.
const BURST = 700; // the point of light bursts
const REVEAL = 1300; // the page starts fading in
const END = 2600; // the universe has settled; scrolling is allowed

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
    // The galaxy is re-rendered every few frames into its own sprite, then stamped onto the sky.
    let galaxy: Frame = { buf: new Uint32Array(0), w: 0, h: 0 };
    let galaxyAge = 99;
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
      galaxyAge = 99;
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
      if (intro && t >= REVEAL && root.dataset.intro === "playing") root.dataset.intro = "ready";
      if (intro && t >= END) {
        intro = false;
        root.dataset.intro = "done";
      }
      const playing = intro && t < END;
      // How far the universe has flown back out after the burst (0 = all at the point, 1 = home).
      const out = playing ? easeOutExpo((t - BURST) / 1700) : 1;
      const secs = reduce ? 0 : time / 1000;
      const scroll = window.scrollY;
      const { buf, w, h } = frame;
      const c: Point = playing
        ? trailTip.known
          ? { x: trailTip.x / PX, y: trailTip.y / PX }
          : { x: w / 2, y: h / 2 }
        : { x: 0, y: 0 };

      buf.fill(P.space);
      if (!playing || t >= BURST) {
        drawNebula(frame, nebula, nw, secs, out);
        drawGalaxy();
        drawPlanet(frame, width, height, scroll);
      }

      // Stars: flowing slowly sideways, drifting with the scroll, twinkling.
      const shown = playing ? clamp((t - BURST) / 300) : 1;
      for (const s of stars) {
        const { drift, flow } = LAYERS[s.layer];
        let x = mod(s.x + secs * flow, width) / PX;
        let y = mod(s.y - scroll * drift, height) / PX;
        if (playing) {
          [x, y] = burst(x, y, c, out);
          if (bayer(x | 0, y | 0) > shown) continue;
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
        if (playing) [x, y] = burst(x, y, c, out);
        const pulse = 0.5 + 0.5 * Math.sin(s.phase + secs * s.speed);
        sparkle(frame, x | 0, y | 0, Math.round(pulse * 3), playing ? shown : 1);
      }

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
          const k = m.age / m.life;
          if (k >= 1) {
            meteors.splice(i, 1);
            continue;
          }
          const fade = Math.sin(Math.PI * k);
          for (let j = 0; j <= m.len; j++) {
            const x = Math.round(m.x - DIR.x * j);
            const y = Math.round(m.y - DIR.y * j);
            const tail = j / m.len;
            if (bayer(x, y) > fade * (1 - tail * 0.85)) continue;
            set(frame, x, y, METEOR[Math.min(METEOR.length - 1, Math.floor(tail * METEOR.length))]);
          }
        }
      }

      if (playing) drawOpening(frame, c, t);
      ctx.putImageData(image!, 0, 0);

      function drawGalaxy() {
        // High on the home screen, off to one side; it scrolls away a little slower than the page.
        const wide = width >= 768;
        const R = (Math.min(width * (wide ? 0.4 : 0.48), height * 0.5) / PX) * (playing ? Math.max(0.02, out) : 1);
        const cx = (width * (wide ? 0.62 : 0.5)) / PX;
        const cy = (height * (wide ? 0.33 : 0.3) - scroll * 0.7) / PX;
        if (cy + R < 0) return;
        galaxyAge += 1;
        if (galaxyAge >= 3 || playing) {
          galaxyAge = 0;
          galaxy = renderGalaxy(R, secs * 0.05 + (1 - out) * 5);
        }
        const ox = Math.round(cx - galaxy.w / 2);
        const oy = Math.round(cy - galaxy.h / 2);
        for (let y = 0; y < galaxy.h; y++) {
          const fy = oy + y;
          if (fy < 0 || fy >= h) continue;
          for (let x = 0; x < galaxy.w; x++) {
            const color = galaxy.buf[y * galaxy.w + x];
            if (!color) continue;
            const fx = ox + x;
            if (fx >= 0 && fx < w) buf[fy * w + fx] = color;
          }
        }
      }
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

// A spiral galaxy seen at a tilt: two arms winding out from a bright magenta core, dithered.
function renderGalaxy(R: number, turn: number): Frame {
  const tilt = -0.42;
  const flat = 0.42;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const reach = R * 1.15;
  const hw = Math.ceil(reach * Math.sqrt(cos * cos + flat * flat * sin * sin)) + 1;
  const hh = Math.ceil(reach * Math.sqrt(sin * sin + flat * flat * cos * cos)) + 1;
  const g: Frame = { buf: new Uint32Array((hw * 2 + 1) * (hh * 2 + 1)), w: hw * 2 + 1, h: hh * 2 + 1 };
  for (let y = 0; y < g.h; y++) {
    const dy = y - hh;
    for (let x = 0; x < g.w; x++) {
      const dx = x - hw;
      const u = dx * cos + dy * sin;
      const v = (-dx * sin + dy * cos) / flat;
      const r = Math.sqrt(u * u + v * v) / R;
      if (r > 1.15) continue;
      const angle = Math.atan2(v, u);
      let arms = 0.5 + 0.5 * Math.cos(2 * (angle - turn) + 5 * Math.log(r + 0.04));
      arms = arms * arms * Math.sqrt(arms);
      const fade = r < 0.72 ? 1 : Math.max(0, 1 - (r - 0.72) / 0.43);
      const density =
        1.3 * Math.exp((-r * r) / 0.008) +
        0.5 * Math.exp((-r * r) / 0.05) +
        (0.1 + 1.2 * arms) * Math.exp(-r * 1.5) * fade +
        0.1 * fade;
      const b = bayer(x, y);
      const level = density + (b - 0.5) * 0.16;
      let i = 0;
      while (i < LEVELS.length && level > LEVELS[i]) i++;
      if (!i) continue;
      const ramp = r < 0.3 + (b - 0.5) * 0.14 ? INNER : OUTER;
      g.buf[y * g.w + x] = ramp[i];
    }
  }
  return g;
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
    for (let x = 0; x < f.w; x++) {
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
function drawNebula(f: Frame, nebula: Float32Array, nw: number, secs: number, out: number) {
  const ox = 24 + Math.round(20 * Math.sin(secs / 37));
  const oy = 24 + Math.round(20 * Math.cos(secs / 51));
  const breathe = 0.05 * Math.sin(secs * 0.35) - (1 - out) * 0.8;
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

// During the burst, everything flies out from the point to where it belongs, with a little twist.
function burst(x: number, y: number, c: Point, out: number): [number, number] {
  const dx = x - c.x;
  const dy = y - c.y;
  const turn = (1 - out) * 1.2;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return [c.x + (dx * cos - dy * sin) * out, c.y + (dx * sin + dy * cos) * out];
}

// The point of light gathering, the burst, the shockwaves, and the dot left behind
// (the trail's own dot takes over as the page fades in).
function drawOpening(f: Frame, c: Point, t: number) {
  const x = Math.round(c.x);
  const y = Math.round(c.y);
  if (t < BURST) {
    const k = t / BURST;
    sparkle(f, x, y, Math.round(k * k * 6), 0.35 + 0.65 * k);
    return;
  }
  const b = t - BURST;
  const reach = Math.hypot(f.w, f.h);

  // The whole screen lights up for a moment, in dithered steps.
  const flash = clamp(1 - b / 650);
  if (flash > 0) {
    const radius = 8 + reach * 0.9 * easeOutCubic(1 - flash);
    for (let py = 0; py < f.h; py++) {
      for (let px = 0; px < f.w; px++) {
        const d = Math.hypot(px - x, py - y) / radius;
        const a = flash * (1 - d);
        if (a <= 0 || bayer(px, py) > a) continue;
        f.buf[py * f.w + px] = a > 0.7 ? P.white : a > 0.45 ? P.blush : a > 0.25 ? P.pink : P.purple3;
      }
    }
  }

  // Two pixel shockwaves racing out past the edges of the screen
  for (const { delay, length, color } of [
    { delay: 0, length: 1300, color: P.ice },
    { delay: 160, length: 1700, color: P.pink },
  ]) {
    const k = clamp((b - delay) / length);
    if (k <= 0 || k >= 1) continue;
    const r = easeOutCubic(k) * reach * 0.75;
    const steps = Math.ceil(Math.PI * 2 * r * 1.3);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.round(x + Math.cos(a) * r);
      const py = Math.round(y + Math.sin(a) * r);
      if (bayer(px, py) < (1 - k) * 1.3) set(f, px, py, color);
    }
  }

  // The newborn dot
  sparkle(f, x, y, 2 + Math.round(4 * clamp(1 - b / 900)), clamp(1 - (t - REVEAL) / (END - REVEAL)));
}

function mod(a: number, n: number) {
  return ((a % n) + n) % n;
}
function smooth(x: number) {
  return x * x * (3 - 2 * x);
}
function clamp(x: number) {
  return Math.min(1, Math.max(0, x));
}
function easeOutCubic(x: number) {
  return 1 - Math.pow(1 - clamp(x), 3);
}
function easeOutExpo(x: number) {
  const k = clamp(x);
  return k === 1 ? 1 : 1 - Math.pow(2, -10 * k);
}
