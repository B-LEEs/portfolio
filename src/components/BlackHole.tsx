"use client";

import { useEffect, useRef, useState } from "react";

// The opening: a black hole with a glowing accretion disk collapses in on itself, flashes, and
// leaves behind the bright dot the trail starts from. Then the page fades in around it.
// Scrolling, clicking or pressing a key skips it. The layout's inline script decides beforehand
// whether it plays at all (not with reduced motion, or when the link points into the page).

const GROW = 700; // the black hole appears
const HOLD = 1500; // it spins
const COLLAPSE = 2500; // it has collapsed to a point
const REVEAL = 2900; // the page starts fading in
const END = 3900; // the overlay is gone

const ACCENT = [255, 122, 69];
const ACCENT_2 = [178, 141, 255];

type Particle = { orbit: number; angle: number; speed: number; size: number; heat: number };

export function BlackHole() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || root.dataset.intro !== "playing" || window.scrollY > window.innerHeight / 2) {
      root.dataset.intro = "done";
      setGone(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    const size = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();

    const R = Math.min(70, Math.min(w, h) * 0.11); // event horizon radius at full size
    const particles: Particle[] = Array.from({ length: 320 }, () => {
      const orbit = 1.35 + Math.pow(Math.random(), 1.6) * 2.4;
      return {
        orbit,
        angle: Math.random() * Math.PI * 2,
        speed: 1.6 / Math.pow(orbit, 1.5),
        size: 0.6 + Math.random() * 1.4,
        heat: 1 - (orbit - 1.35) / 2.4,
      };
    });

    let frame = 0;
    let start = 0;
    let last = 0;
    let spin = 0;
    let finished = false;

    const finish = (fast: boolean) => {
      if (finished) return;
      finished = true;
      root.dataset.intro = "done";
      canvas.style.transition = `opacity ${fast ? 300 : 900}ms ease`;
      canvas.style.opacity = "0";
      window.setTimeout(() => setGone(true), fast ? 320 : 920);
    };
    const skip = () => {
      cancelAnimationFrame(frame);
      finish(true);
    };

    // Where the dot is born: the trail's tip if the trail has drawn it, else just below the start arrow.
    const target = () => {
      const tip = document.querySelector<SVGGElement>("[data-trail-tip]");
      const box = tip?.getBoundingClientRect();
      if (box && box.width > 0 && tip?.hasAttribute("transform")) {
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }
      const start = document.querySelector("[data-trail-start]")?.getBoundingClientRect();
      if (start) return { x: start.left + start.width / 2, y: start.bottom };
      return { x: w / 2, y: h / 2 };
    };

    const tick = (now: number) => {
      if (!start) {
        start = now;
        last = now;
      }
      const t = now - start;
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      const { x: cx, y: cy } = target();

      // Fade the previous frame instead of clearing it, so fast particles leave short streaks.
      // After the collapse, clear fully so the dot matches the trail's tip exactly.
      if (t < COLLAPSE + 120) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
      } else {
        ctx.clearRect(0, 0, w, h);
      }

      // How big the black hole is right now: grows in, holds, then collapses faster and faster.
      let scale: number;
      if (t < GROW) scale = easeOutCubic(t / GROW);
      else if (t < HOLD) scale = 1;
      else if (t < COLLAPSE) scale = 1 - easeInCubic((t - HOLD) / (COLLAPSE - HOLD));
      else scale = 0;
      const radius = R * scale;
      spin += dt * (1 + 6 * (1 - scale) * (t > HOLD ? 1 : 0));

      if (t < COLLAPSE) {
        drawHole(ctx, cx, cy, radius, particles, spin, t < GROW ? t / GROW : 1);
      } else {
        drawBirth(ctx, cx, cy, t - COLLAPSE, Math.max(w, h));
      }

      if (t >= REVEAL && root.dataset.intro === "playing") root.dataset.intro = "done";
      if (t >= END - 900) {
        finish(false);
        if (t < END) frame = requestAnimationFrame(tick);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const opts = { passive: true } as const;
    window.addEventListener("wheel", skip, opts);
    window.addEventListener("touchstart", skip, opts);
    window.addEventListener("pointerdown", skip, opts);
    window.addEventListener("keydown", skip);
    window.addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchstart", skip);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("resize", size);
    };
  }, []);

  if (gone) return null;
  return <canvas ref={canvasRef} aria-hidden className="intro-canvas pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}

function drawHole(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  particles: Particle[],
  spin: number,
  appear: number,
) {
  const tilt = 0.28; // the disk is seen nearly edge-on
  const plot = (p: Particle) => {
    const a = p.angle + spin * p.speed * 3;
    const r = radius * p.orbit;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * tilt, front: Math.sin(a) > 0, a };
  };

  // Soft glow around everything
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.8, cx, cy, radius * 4.5);
  glow.addColorStop(0, rgba(ACCENT, 0.22 * appear));
  glow.addColorStop(0.4, rgba(ACCENT_2, 0.08 * appear));
  glow.addColorStop(1, rgba(ACCENT_2, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 4.5, 0, Math.PI * 2);
  ctx.fill();

  // The far half of the disk, behind the hole
  particles.forEach((p) => {
    const q = plot(p);
    if (!q.front) dot(ctx, q.x, q.y, p, q.a, appear * 0.7);
  });

  // The light bent over the top and under the bottom of the hole (the lensed back of the disk)
  ctx.lineWidth = Math.max(1, radius * 0.08);
  ctx.strokeStyle = rgba(ACCENT, 0.55 * appear);
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 1.45, radius * 1.25, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.strokeStyle = rgba(ACCENT_2, 0.35 * appear);
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 1.3, radius * 1.1, 0, Math.PI * 0.1, Math.PI * 0.9);
  ctx.stroke();

  // The event horizon, edged by a thin photon ring
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, radius * 0.04);
  ctx.strokeStyle = `rgba(255,236,220,${0.9 * appear})`;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.04, 0, Math.PI * 2);
  ctx.stroke();

  // The near half of the disk, in front of the hole
  particles.forEach((p) => {
    const q = plot(p);
    if (q.front) dot(ctx, q.x, q.y, p, q.a, appear);
  });
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, p: Particle, angle: number, alpha: number) {
  // The side of the disk turning toward us looks brighter.
  const beam = 0.55 + 0.45 * Math.cos(angle + Math.PI / 2);
  const color = mix(ACCENT_2, p.heat > 0.6 ? [255, 236, 220] : ACCENT, p.heat);
  ctx.fillStyle = rgba(color, alpha * (0.35 + 0.65 * beam));
  ctx.beginPath();
  ctx.arc(x, y, p.size, 0, Math.PI * 2);
  ctx.fill();
}

// The flash, the shockwave, and the dot that is left behind (the same look as the trail's tip).
function drawBirth(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number, span: number) {
  const flash = Math.max(0, 1 - t / 450);
  if (flash > 0) {
    const r = 20 + 140 * easeOutCubic(1 - flash);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,255,${flash})`);
    g.addColorStop(0.3, rgba(ACCENT, flash * 0.6));
    g.addColorStop(1, rgba(ACCENT_2, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const wave = Math.min(1, t / 1100);
  if (wave < 1) {
    ctx.lineWidth = 2 * (1 - wave) + 0.5;
    ctx.strokeStyle = rgba(ACCENT_2, 0.5 * (1 - wave));
    ctx.beginPath();
    ctx.arc(cx, cy, easeOutCubic(wave) * span * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bloom = 12 + 30 * Math.max(0, 1 - t / 800);
  ctx.fillStyle = rgba(ACCENT_2, 0.2 + 0.25 * flash);
  ctx.beginPath();
  ctx.arc(cx, cy, bloom, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function easeOutCubic(x: number) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
}
function easeInCubic(x: number) {
  const c = Math.min(1, Math.max(0, x));
  return c * c * c;
}
function mix(a: number[], b: number[], t: number) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}
function rgba(c: number[], a: number) {
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
}
