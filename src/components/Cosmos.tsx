"use client";

import { useEffect, useRef } from "react";

// The universe behind the page, and the opening that happens inside it.
//
// Always alive: three layers of twinkling stars flow slowly across the sky (and drift with the
// scroll, nearer layers more, for depth), a distant spiral galaxy turns, nebulae drift and
// breathe, and now and then a shooting star crosses.
//
// On load, like a loading screen: the sky is dark, a point of light gathers, then bursts, and the
// universe flies out from it, leaving the glowing dot the trail starts from. The page can't be
// scrolled until it's over (see globals.css). The layout's inline script decides beforehand
// whether it plays (not with reduced motion, or when the link points into the page).

type Star = { x: number; y: number; r: number; base: number; phase: number; speed: number; tint: string };
type Arm = { radius: number; angle: number; size: number; alpha: number; tint: number[] };
type Meteor = { x: number; y: number; vx: number; vy: number; life: number; age: number };
type Point = { x: number; y: number };

const LAYERS = [
  { density: 0.00022, size: [0.3, 0.8], drift: 0.02, flow: 3 },
  { density: 0.00009, size: [0.6, 1.2], drift: 0.06, flow: 6 },
  { density: 0.00002, size: [1.0, 1.8], drift: 0.12, flow: 10 },
] as const;
const TINTS = ["255,255,255", "255,255,255", "255,255,255", "210,200,255", "255,215,190"];

// The opening's timeline, in milliseconds.
const BURST = 700; // the point of light bursts
const REVEAL = 1300; // the page starts fading in
const END = 2600; // the universe has settled; scrolling is allowed

const ACCENT = [255, 122, 69];
const ACCENT_2 = [178, 141, 255];
const HOT = [255, 236, 220];

export function Cosmos() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nebulaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const nebula = nebulaRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !nebula || !ctx) return;

    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let layers: Star[][] = [];
    let galaxy: Arm[] = [];
    const meteors: Meteor[] = [];
    let nextMeteor = 2500 + Math.random() * 3000;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;

    let intro = root.dataset.intro === "playing";
    let introStart = 0;
    if (intro) window.scrollTo(0, 0);

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Phones resize the viewport as the address bar hides; keep the same sky when only the height changes.
      const keep = layers.length > 0 && window.innerWidth === width;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (keep) return;
      layers = LAYERS.map(({ density, size }) =>
        Array.from({ length: Math.round(width * Math.max(height, 700) * density) }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          r: size[0] + Math.random() * (size[1] - size[0]),
          base: 0.35 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          speed: 0.4 + Math.random() * 1.2,
          tint: TINTS[Math.floor(Math.random() * TINTS.length)],
        })),
      );
      // A distant spiral galaxy: two arms of faint dust around a warm core.
      galaxy = Array.from({ length: 700 }, (_, i) => {
        const core = i < 140;
        const t = Math.random();
        const radius = core ? Math.pow(Math.random(), 2) * 0.18 : 0.08 + t * 0.92;
        const arm = (i % 2) * Math.PI;
        const angle = core ? Math.random() * Math.PI * 2 : arm + t * 4.2 + (Math.random() - 0.5) * 0.6 * (1 - t * 0.5);
        return {
          radius,
          angle,
          size: core ? 0.6 + Math.random() * 0.8 : 0.4 + Math.random() * 0.8,
          alpha: core ? 0.5 + Math.random() * 0.4 : (0.15 + Math.random() * 0.45) * (1 - t * 0.6),
          tint: core ? HOT : mix(ACCENT_2, [150, 180, 255], Math.random()),
        };
      });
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
        nebula.style.transform = "";
        nebula.style.opacity = "";
      }
      const playing = intro && t < END;
      const c = playing ? birthPoint(width, height) : { x: 0, y: 0 };
      // How far the universe has flown back out after the burst (0 = all at the point, 1 = home).
      const out = playing ? easeOutExpo((t - BURST) / 1700) : 1;
      if (playing) moveNebula(nebula, c, t, out);

      ctx.clearRect(0, 0, width, height);
      const secs = time / 1000;
      const scroll = reduce ? 0 : window.scrollY;

      // The galaxy, far away: turns slowly and barely moves with the scroll.
      if (out > 0) {
        const gx = width * 0.78;
        const gy = height * 0.26 - scroll * 0.03;
        const size = Math.min(width, height) * 0.2;
        const turn = reduce ? 0 : secs * 0.025;
        const tilt = 0.42;
        const cos = Math.cos(-0.5);
        const sin = Math.sin(-0.5);
        for (const a of galaxy) {
          const ang = a.angle + turn / (0.3 + a.radius);
          const px = Math.cos(ang) * a.radius * size;
          const py = Math.sin(ang) * a.radius * size * tilt;
          let x = gx + px * cos - py * sin;
          let y = gy + px * sin + py * cos;
          if (playing) [x, y] = burst(x, y, c, out);
          ctx.fillStyle = rgba(a.tint, a.alpha * out * (0.8 + 0.2 * Math.sin(secs * 0.8 + a.angle * 3)));
          ctx.fillRect(x - a.size / 2, y - a.size / 2, a.size, a.size);
        }
        const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, size * 0.35);
        glow.addColorStop(0, rgba(HOT, 0.16 * out));
        glow.addColorStop(1, rgba(ACCENT_2, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(gx - size, gy - size, size * 2, size * 2);
      }

      // The stars: flowing slowly sideways, drifting with the scroll, twinkling.
      layers.forEach((stars, li) => {
        const { drift, flow } = LAYERS[li];
        const shiftY = scroll * drift;
        const shiftX = reduce ? 0 : secs * flow;
        for (const s of stars) {
          let x = (((s.x + shiftX) % width) + width) % width;
          let y = (((s.y - shiftY) % height) + height) % height;
          let alpha = s.base * (reduce ? 1 : 0.6 + 0.4 * Math.sin(s.phase + secs * s.speed));
          if (playing) {
            [x, y] = burst(x, y, c, out);
            alpha *= clamp((t - BURST) / 250);
            if (alpha <= 0.01) continue;
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = `rgb(${s.tint})`;
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, Math.PI * 2);
          ctx.fill();
          if (s.r > 1.4) {
            ctx.globalAlpha = alpha * 0.12;
            ctx.beginPath();
            ctx.arc(x, y, s.r * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      ctx.globalAlpha = 1;

      // Shooting stars, every few seconds once the opening is over.
      if (!reduce && !playing) {
        nextMeteor -= dt;
        if (nextMeteor <= 0) {
          nextMeteor = 3500 + Math.random() * 6000;
          const angle = Math.PI * (0.15 + Math.random() * 0.2) * (Math.random() < 0.5 ? 1 : -1);
          const speed = 0.9 + Math.random() * 0.7;
          const fromLeft = angle > 0;
          meteors.push({
            x: fromLeft ? Math.random() * width * 0.6 : width * (0.4 + Math.random() * 0.6),
            y: Math.random() * height * 0.5,
            vx: Math.cos(Math.abs(angle)) * speed * (fromLeft ? 1 : -1),
            vy: Math.sin(Math.abs(angle)) * speed,
            life: 700 + Math.random() * 600,
            age: 0,
          });
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          m.age += dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          const k = m.age / m.life;
          if (k >= 1) {
            meteors.splice(i, 1);
            continue;
          }
          const fade = Math.sin(Math.PI * k);
          const tail = 90 * fade + 20;
          const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail);
          g.addColorStop(0, `rgba(255,255,255,${0.9 * fade})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail);
          ctx.stroke();
        }
      }

      if (playing) drawOpening(ctx, c, t, Math.hypot(width, height), width, height);
    };

    const loop = (time: number) => {
      draw(time);
      frame = requestAnimationFrame(loop);
    };
    const onResize = () => {
      build();
      draw(performance.now());
    };

    build();
    if (reduce) draw(0);
    else frame = requestAnimationFrame(loop);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Nebulae: faint clouds in the trail's colors, drifting and breathing. The outer layer is moved by the opening. */}
      <div ref={nebulaRef} className="absolute inset-0">
        <div className="cosmos-nebula absolute -inset-1/2" />
        <div className="cosmos-nebula-2 absolute -inset-1/2" />
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

// Where the dot is born: the trail's tip once the trail has placed it, else the middle of the home screen.
function birthPoint(width: number, height: number): Point {
  const tip = document.querySelector<SVGGElement>("[data-trail-tip]");
  if (tip?.hasAttribute("transform")) {
    const box = tip.getBoundingClientRect();
    if (box.width > 0) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  const start = document.querySelector("[data-trail-start]")?.getBoundingClientRect();
  if (start && start.width > 0) return { x: start.left + start.width / 2, y: start.top };
  return { x: width / 2, y: height / 2 };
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

// The nebulae are flung out from the point with everything else.
function moveNebula(el: HTMLDivElement, c: Point, t: number, out: number) {
  el.style.transformOrigin = `${c.x}px ${c.y}px`;
  el.style.transform = `rotate(${70 * (1 - out)}deg) scale(${0.02 + 0.98 * out})`;
  el.style.opacity = `${t < BURST ? 0 : out}`;
}

// The point of light gathering, the burst, the shockwaves, and the dot left behind
// (drawn to match the trail's tip, which takes over as the page fades in).
function drawOpening(ctx: CanvasRenderingContext2D, c: Point, t: number, reach: number, width: number, height: number) {
  if (t < BURST) {
    // Gathering: a tiny point brightening and trembling in the dark.
    const k = easeInCubic(t / BURST);
    const r = 2 + 10 * k + Math.sin(t / 30) * k;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 4);
    g.addColorStop(0, `rgba(255,255,255,${0.3 + 0.7 * k})`);
    g.addColorStop(0.3, rgba(ACCENT_2, 0.5 * k));
    g.addColorStop(1, rgba(ACCENT_2, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const b = t - BURST;

  // The whole page lights up for a moment.
  const flash = clamp(1 - b / 700);
  if (flash > 0) {
    const r = 30 + reach * 0.8 * easeOutCubic(1 - flash);
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, `rgba(255,255,255,${flash})`);
    g.addColorStop(0.15, rgba(HOT, flash * 0.6));
    g.addColorStop(0.45, rgba(ACCENT, flash * 0.2));
    g.addColorStop(1, rgba(ACCENT_2, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  // Two shockwaves racing out past the edges of the screen
  [
    { delay: 0, length: 1300, color: ACCENT_2, width: 3 },
    { delay: 150, length: 1700, color: ACCENT, width: 1.5 },
  ].forEach(({ delay, length, color, width: w }) => {
    const k = clamp((b - delay) / length);
    if (k <= 0 || k >= 1) return;
    ctx.lineWidth = w * (1 - k) + 0.5;
    ctx.strokeStyle = rgba(color, 0.6 * (1 - k));
    ctx.beginPath();
    ctx.arc(c.x, c.y, easeOutCubic(k) * reach * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  });

  // The newborn dot, fading out as the trail's own dot fades in on top of it
  const fade = clamp(1 - (t - REVEAL) / (END - REVEAL));
  const bloom = 12 + 50 * clamp(1 - b / 900);
  ctx.fillStyle = rgba(ACCENT_2, (0.2 + 0.3 * flash) * fade);
  ctx.beginPath();
  ctx.arc(c.x, c.y, bloom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${fade})`;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function clamp(x: number) {
  return Math.min(1, Math.max(0, x));
}
function easeOutCubic(x: number) {
  return 1 - Math.pow(1 - clamp(x), 3);
}
function easeInCubic(x: number) {
  const k = clamp(x);
  return k * k * k;
}
function easeOutExpo(x: number) {
  const k = clamp(x);
  return k === 1 ? 1 : 1 - Math.pow(2, -10 * k);
}
function mix(a: number[], b: number[], t: number) {
  const k = clamp(t);
  return a.map((v, i) => Math.round(v + (b[i] - v) * k));
}
function rgba(c: number[], a: number) {
  return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a)})`;
}
