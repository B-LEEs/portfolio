"use client";

import { useEffect, useRef } from "react";

// The universe behind the page: faint nebulae and three layers of stars. The nearer layers drift
// a little as you scroll, which gives the page depth, and the stars twinkle slowly.

type Star = { x: number; y: number; r: number; base: number; phase: number; speed: number; tint: string };

const LAYERS = [
  { density: 0.00022, size: [0.3, 0.8], drift: 0.02 },
  { density: 0.00009, size: [0.6, 1.2], drift: 0.06 },
  { density: 0.00002, size: [1.0, 1.8], drift: 0.12 },
] as const;

const TINTS = ["255,255,255", "255,255,255", "255,255,255", "210,200,255", "255,215,190"];

export function Cosmos() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let layers: Star[][] = [];
    let width = 0;
    let height = 0;
    let frame = 0;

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
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const scroll = reduce ? 0 : window.scrollY;
      layers.forEach((stars, li) => {
        const shift = scroll * LAYERS[li].drift;
        for (const s of stars) {
          const y = (((s.y - shift) % height) + height) % height;
          const twinkle = reduce ? 1 : 0.65 + 0.35 * Math.sin(s.phase + (time / 1000) * s.speed);
          ctx.globalAlpha = s.base * twinkle;
          ctx.fillStyle = `rgb(${s.tint})`;
          ctx.beginPath();
          ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
          ctx.fill();
          // The biggest stars get a soft halo.
          if (s.r > 1.4) {
            ctx.globalAlpha = s.base * twinkle * 0.12;
            ctx.beginPath();
            ctx.arc(s.x, y, s.r * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      ctx.globalAlpha = 1;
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
      {/* Nebulae: wide, very faint clouds in the trail's two colors */}
      <div className="cosmos-nebula absolute inset-0" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
