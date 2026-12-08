"use client";

import { useEffect, useRef } from "react";

// The universe behind the page, and the opening that happens inside it.
//
// Normally: faint nebulae and three layers of twinkling stars; the nearer layers drift a little
// as you scroll, which gives the page depth.
//
// On load: a black hole the size of the page forms where the trail begins. Its disk stretches
// across the screen and the stars around it are bent by its gravity. Then it collapses, pulling
// the stars and nebulae in with it, flashes, and the universe bursts back out from a single
// glowing dot: the dot the trail starts from. Scrolling, clicking or pressing a key skips it.
// The layout's inline script decides beforehand whether it plays (not with reduced motion, or
// when the link points into the page).

type Star = { x: number; y: number; r: number; base: number; phase: number; speed: number; tint: string };
type Particle = { orbit: number; angle: number; speed: number; size: number; heat: number };
type Point = { x: number; y: number };

const LAYERS = [
  { density: 0.00022, size: [0.3, 0.8], drift: 0.02 },
  { density: 0.00009, size: [0.6, 1.2], drift: 0.06 },
  { density: 0.00002, size: [1.0, 1.8], drift: 0.12 },
] as const;
const TINTS = ["255,255,255", "255,255,255", "255,255,255", "210,200,255", "255,215,190"];

// The opening's timeline, in milliseconds.
const GROW = 1100; // the black hole has formed
const HOLD = 2400; // it starts collapsing
const COLLAPSE = 3500; // it has collapsed to a point
const REVEAL = 4000; // the page starts fading in
const END = 5200; // the universe has settled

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
    let disk: Particle[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;

    // The opening plays only if the layout's script asked for it and the page is at the top.
    let intro = root.dataset.intro === "playing" && window.scrollY < window.innerHeight / 2;
    if (!intro) root.dataset.intro = "done";
    let introStart = 0;
    let lastTime = 0;
    let spin = 0;

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Phones resize the viewport as the address bar hides; keep the same stars when only the height changes.
      const keep = layers.length > 0 && window.innerWidth === width;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (keep) return;
      layers = LAYERS.map(({ density, size }) =>
        Array.from({ length: Math.round(width * height * density) }, () => ({
          x: Math.random() * width,
          y: Math.random() * Math.max(height, 1000),
          r: size[0] + Math.random() * (size[1] - size[0]),
          base: 0.35 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          speed: 0.4 + Math.random() * 1.2,
          tint: TINTS[Math.floor(Math.random() * TINTS.length)],
        })),
      );
      // The accretion disk: denser and hotter near the hole, reaching past the edges of the screen.
      disk = Array.from({ length: Math.round(Math.min(1400, width * 1.1)) }, () => {
        const orbit = 1.35 + Math.pow(Math.random(), 2.2) * 7;
        return {
          orbit,
          angle: Math.random() * Math.PI * 2,
          speed: 1.4 / Math.pow(orbit / 1.35, 1.5),
          size: 0.5 + Math.random() * (orbit < 3 ? 1.8 : 1.2),
          heat: Math.max(0, 1 - (orbit - 1.35) / 5),
        };
      });
    };

    const endIntro = (fast: boolean) => {
      intro = false;
      root.dataset.intro = "done";
      nebula.style.transition = fast ? "transform 0.8s ease, opacity 0.8s ease" : "";
      nebula.style.transform = "";
      nebula.style.opacity = "";
    };
    const skip = () => {
      if (intro) endIntro(true);
    };

    // Where the dot is born: the trail's tip once the trail has placed it, else below the start arrow.
    const birthPoint = (): Point => {
      const tip = document.querySelector<SVGGElement>("[data-trail-tip]");
      if (tip?.hasAttribute("transform")) {
        const box = tip.getBoundingClientRect();
        if (box.width > 0) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }
      const start = document.querySelector("[data-trail-start]")?.getBoundingClientRect();
      if (start && start.width > 0) return { x: start.left + start.width / 2, y: start.bottom + 30 };
      return { x: width / 2, y: height * 0.6 };
    };

    const draw = (time: number) => {
      const dt = lastTime ? Math.min(50, time - lastTime) / 1000 : 0;
      lastTime = time;
      if (intro && !introStart) introStart = time;
      const t = intro ? time - introStart : Infinity;
      if (intro && t >= END) endIntro(false);
      if (intro && t >= REVEAL && root.dataset.intro === "playing") root.dataset.intro = "done";

      const playing = intro && t < END;
      const R = Math.min(width, height) * 0.16; // the event horizon at full size
      const c = playing ? birthPoint() : { x: 0, y: 0 };
      const u = clamp((t - HOLD) / (COLLAPSE - HOLD)); // how far the collapse has gone
      const holeScale = t < GROW ? easeOutCubic(t / GROW) : 1 - easeInCubic(u);
      if (playing) spin += dt * (1 + 7 * easeInCubic(u));

      // During the collapse, fade the last frame instead of clearing it, so everything falling in streaks.
      if (playing && t > HOLD && t < COLLAPSE + 150) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = "source-over";
      } else {
        ctx.clearRect(0, 0, width, height);
      }

      if (playing) moveNebula(nebula, c, t, u);

      const scroll = reduce ? 0 : window.scrollY;
      const reach = Math.hypot(width, height);
      layers.forEach((stars, li) => {
        const shift = scroll * LAYERS[li].drift;
        for (const s of stars) {
          let x = s.x;
          let y = (((s.y - shift) % height) + height) % height;
          let alpha = s.base * (reduce ? 1 : 0.65 + 0.35 * Math.sin(s.phase + (time / 1000) * s.speed));
          if (playing) {
            const p = warpStar(x, y, c, t, u, R * holeScale, spin, reach);
            x = p.x;
            y = p.y;
            alpha *= p.alpha;
            if (alpha <= 0.01) continue;
          }
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.fillStyle = `rgb(${s.tint})`;
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, Math.PI * 2);
          ctx.fill();
          // The biggest stars get a soft halo.
          if (s.r > 1.4) {
            ctx.globalAlpha = Math.min(1, alpha) * 0.12;
            ctx.beginPath();
            ctx.arc(x, y, s.r * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      ctx.globalAlpha = 1;

      if (playing) {
        if (t < COLLAPSE) drawHole(ctx, c, R, holeScale, u, disk, spin, clamp(t / GROW), reach);
        else drawBirth(ctx, c, t - COLLAPSE, reach, clamp(1 - (t - REVEAL) / (END - REVEAL)));
      }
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

    const passive = { passive: true } as const;
    window.addEventListener("resize", onResize);
    window.addEventListener("wheel", skip, passive);
    window.addEventListener("touchstart", skip, passive);
    window.addEventListener("pointerdown", skip, passive);
    window.addEventListener("keydown", skip);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchstart", skip);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Nebulae: wide, very faint clouds in the trail's colors. The outer layer is moved by the opening. */}
      <div ref={nebulaRef} className="absolute inset-0">
        <div className="cosmos-nebula absolute -inset-1/2" />
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

// Where a star appears while the black hole is around.
function warpStar(x: number, y: number, c: Point, t: number, u: number, radius: number, spin: number, reach: number) {
  const dx = x - c.x;
  const dy = y - c.y;
  const d = Math.max(0.001, Math.hypot(dx, dy));
  let angle = Math.atan2(dy, dx);
  let dist: number;
  let alpha = 1;

  if (t < COLLAPSE) {
    // Gravitational lensing: light passing close to the hole is bent, so stars near it are pushed
    // out into a bright crowd around the edge, and the sky around it swirls.
    const einstein = radius * 1.45;
    dist = (d + Math.sqrt(d * d + 4 * einstein * einstein)) / 2;
    angle += (spin * 0.35 * einstein * einstein) / (d * d + einstein * einstein);
    if (u > 0) {
      // Falling in: the nearest stars go first, the farthest last, spiralling as they go.
      const fall = easeInCubic(clamp(u * 1.5 - (0.5 * d) / reach));
      dist *= 1 - fall;
      angle += fall * 2.2;
      alpha = 1 - fall * 0.4;
    }
  } else {
    // The burst: everything flies back out from the point to where it belongs.
    const k = clamp((t - COLLAPSE) / 1600);
    dist = d * easeOutExpo(k);
    angle += (1 - easeOutExpo(k)) * 1.2;
    alpha = clamp((t - COLLAPSE) / 250);
  }
  return { x: c.x + Math.cos(angle) * dist, y: c.y + Math.sin(angle) * dist, alpha };
}

// The nebulae get dragged into the hole, twisted, and flung back out with everything else.
function moveNebula(el: HTMLDivElement, c: Point, t: number, u: number) {
  let scale: number;
  let turn: number;
  let opacity: number;
  if (t < COLLAPSE) {
    const pull = easeInCubic(u);
    scale = 1 + 0.06 * clamp(t / GROW) - 0.98 * pull;
    turn = 8 * clamp(t / HOLD) + 70 * pull;
    opacity = 1 - 0.7 * pull;
  } else {
    const k = easeOutExpo(clamp((t - COLLAPSE) / 1800));
    scale = 0.02 + 0.98 * k;
    turn = 78 * (1 - k);
    opacity = k;
  }
  el.style.transition = "";
  el.style.transformOrigin = `${c.x}px ${c.y}px`;
  el.style.transform = `rotate(${turn}deg) scale(${scale})`;
  el.style.opacity = `${opacity}`;
}

function drawHole(
  ctx: CanvasRenderingContext2D,
  c: Point,
  R: number,
  scale: number,
  u: number,
  disk: Particle[],
  spin: number,
  appear: number,
  reach: number,
) {
  const radius = R * scale;
  const tilt = 0.2; // the disk is seen nearly edge-on

  const place = (p: Particle) => {
    // In the collapse the inner disk falls first and the outer disk follows.
    const fall = easeInCubic(clamp(u * 1.4 - (0.4 * (p.orbit - 1.35)) / 7));
    const a = p.angle + spin * p.speed;
    const r = R * p.orbit * (u > 0 ? (1 - fall) * Math.max(scale, 0.25) + fall * scale : scale);
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * tilt, front: Math.sin(a) > 0, a };
  };

  // A wide glow that lights up the whole page
  const glow = ctx.createRadialGradient(c.x, c.y, radius * 0.9, c.x, c.y, Math.max(radius * 6, reach * 0.5 * scale));
  glow.addColorStop(0, rgba(ACCENT, 0.3 * appear));
  glow.addColorStop(0.25, rgba(ACCENT_2, 0.12 * appear));
  glow.addColorStop(1, rgba(ACCENT_2, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // The far half of the disk, behind the hole
  for (const p of disk) {
    const q = place(p);
    if (!q.front) drawParticle(ctx, q.x, q.y, p, q.a, appear * 0.75);
  }

  // The back of the disk, bent up over the top of the hole and under its bottom by gravity
  ctx.save();
  ctx.shadowColor = rgba(ACCENT, 0.9 * appear);
  ctx.shadowBlur = radius * 0.4;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1, radius * 0.16);
  ctx.strokeStyle = arcGradient(ctx, c, radius, appear, 0.75);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, radius * 1.42, radius * 1.3, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, radius * 0.07);
  ctx.strokeStyle = arcGradient(ctx, c, radius, appear, 0.4);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, radius * 1.22, radius * 1.12, 0, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.restore();

  // The event horizon, edged by a thin, bright photon ring
  const hole = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radius * 1.02);
  hole.addColorStop(0.9, "#000");
  hole.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius * 1.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = rgba(HOT, appear);
  ctx.shadowBlur = Math.max(6, radius * 0.15);
  ctx.lineWidth = Math.max(1, radius * 0.025);
  ctx.strokeStyle = rgba(HOT, 0.95 * appear);
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius * 1.03, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // The near half of the disk, crossing in front of the hole
  for (const p of disk) {
    const q = place(p);
    if (q.front) drawParticle(ctx, q.x, q.y, p, q.a, appear);
  }
}

function drawParticle(ctx: CanvasRenderingContext2D, x: number, y: number, p: Particle, angle: number, alpha: number) {
  // The side of the disk turning toward us is brighter (relativistic beaming).
  const beam = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(angle + Math.PI / 2));
  const color = p.heat > 0.55 ? mix(ACCENT, HOT, (p.heat - 0.55) / 0.45) : mix(ACCENT_2, ACCENT, p.heat / 0.55);
  ctx.fillStyle = rgba(color, alpha * beam * (0.3 + 0.7 * p.heat + 0.25));
  ctx.beginPath();
  ctx.arc(x, y, p.size, 0, Math.PI * 2);
  ctx.fill();
}

function arcGradient(ctx: CanvasRenderingContext2D, c: Point, radius: number, appear: number, strength: number) {
  const g = ctx.createLinearGradient(c.x - radius * 1.5, c.y, c.x + radius * 1.5, c.y);
  g.addColorStop(0, rgba(ACCENT_2, strength * 0.6 * appear));
  g.addColorStop(0.5, rgba(HOT, strength * appear));
  g.addColorStop(1, rgba(ACCENT, strength * appear));
  return g;
}

// The flash, the shockwaves, and the dot that is left behind (the same look as the trail's tip).
function drawBirth(ctx: CanvasRenderingContext2D, c: Point, t: number, reach: number, fade: number) {
  // The whole page lights up for a moment.
  const flash = clamp(1 - t / 700);
  if (flash > 0) {
    const r = 30 + reach * 0.8 * easeOutCubic(1 - flash);
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, `rgba(255,255,255,${flash})`);
    g.addColorStop(0.15, rgba(HOT, flash * 0.6));
    g.addColorStop(0.45, rgba(ACCENT, flash * 0.2));
    g.addColorStop(1, rgba(ACCENT_2, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  // Two shockwaves racing out past the edges of the screen
  [
    { delay: 0, length: 1300, color: ACCENT_2, width: 3 },
    { delay: 150, length: 1700, color: ACCENT, width: 1.5 },
  ].forEach(({ delay, length, color, width }) => {
    const k = clamp((t - delay) / length);
    if (k <= 0 || k >= 1) return;
    ctx.lineWidth = width * (1 - k) + 0.5;
    ctx.strokeStyle = rgba(color, 0.6 * (1 - k));
    ctx.beginPath();
    ctx.arc(c.x, c.y, easeOutCubic(k) * reach * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  });

  // The newborn dot
  const bloom = 12 + 50 * clamp(1 - t / 900);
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
