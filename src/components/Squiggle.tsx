"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { useEffect, useRef, useState } from "react";

type Layout = { width: number; height: number; d: string; startY: number; endY: number };

// The line runs from the element marked data-squiggle="start" to the one marked
// data-squiggle="end", swinging left and right down the page. It draws itself as you scroll.
export function Squiggle() {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGGElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const layoutRef = useRef<Layout | null>(null);
  const reduce = useReducedMotion();

  // How far down the line should be drawn (0 to 1): a little past the middle of the screen.
  const { scrollY } = useScroll();
  const target = useMotionValue(0);
  const drawn = useSpring(target, { stiffness: 140, damping: 32, restDelta: 0.0005 });
  const full = useMotionValue(1);

  useMotionValueEvent(scrollY, "change", () => target.set(progressFor(layoutRef.current)));
  // Keep the glowing dot on the end of the drawn line.
  useMotionValueEvent(drawn, "change", (v) => placeTip(pathRef.current, tipRef.current, v));
  useEffect(() => placeTip(pathRef.current, tipRef.current, reduce ? 1 : drawn.get()));

  useEffect(() => {
    const container = svgRef.current?.parentElement;
    if (!container) return;

    const measure = () => {
      const start = container.querySelector<HTMLElement>("[data-squiggle=start]");
      const end = container.querySelector<HTMLElement>("[data-squiggle=end]");
      if (!start || !end) return;
      // Layout positions (not on-screen ones), so the sections' fade/slide doesn't skew them.
      const s = offsetWithin(start, container);
      const e = offsetWithin(end, container);
      const width = container.clientWidth;
      const height = container.scrollHeight;
      const sx = s.left + start.offsetWidth / 2;
      const sy = s.top + start.offsetHeight;
      const ex = e.left + end.offsetWidth / 2;
      const ey = e.top;
      const next = { width, height, d: buildPath(sx, sy, ex, ey, width, window.innerHeight), startY: sy, endY: ey };
      layoutRef.current = next;
      setLayout(next);
      target.set(progressFor(next));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [target]);

  return (
    <svg
      ref={svgRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      width={layout?.width}
      height={layout?.height}
      viewBox={layout ? `0 0 ${layout.width} ${layout.height}` : undefined}
      fill="none"
    >
      {layout && (
        <>
          <defs>
            <linearGradient id="squiggle-gradient" x1="0" y1="0" x2="0" y2={layout.height} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-2)" />
            </linearGradient>
          </defs>
          {/* Faint track showing the whole route */}
          <path d={layout.d} stroke="white" strokeOpacity={0.06} strokeWidth={2} strokeLinecap="round" />
          {/* The part that draws itself as you scroll */}
          <motion.path
            ref={pathRef}
            d={layout.d}
            stroke="url(#squiggle-gradient)"
            strokeWidth={3}
            strokeLinecap="round"
            style={{ pathLength: reduce ? full : drawn }}
          />
          <g ref={tipRef}>
            <circle r={14} fill="var(--accent-2)" opacity={0.18} />
            <circle r={5} fill="white" />
          </g>
        </>
      )}
    </svg>
  );
}

// Smooth S-curves that leave vertically, swing to alternating sides, and arrive vertically.
function buildPath(sx: number, sy: number, ex: number, ey: number, width: number, vh: number) {
  const span = ey - sy;
  const turns = Math.max(2, Math.round(span / (vh * 0.85)));
  const left = width * (width < 640 ? 0.08 : 0.1);
  const right = width - left;
  const points: [number, number][] = [[sx, sy]];
  for (let i = 1; i < turns; i++) {
    points.push([i % 2 === 1 ? right : left, sy + (span * i) / turns]);
  }
  points.push([ex, ey]);

  let d = `M ${sx} ${sy}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const pull = (y1 - y0) * 0.55;
    d += ` C ${x0} ${y0 + pull} ${x1} ${y1 - pull} ${x1} ${y1}`;
  }
  return d;
}

function progressFor(l: Layout | null) {
  if (!l) return 0;
  const tipY = window.scrollY + window.innerHeight * 0.6;
  return clamp((tipY - l.startY) / (l.endY - l.startY), 0, 1);
}

function placeTip(path: SVGPathElement | null, tip: SVGGElement | null, v: number) {
  if (!path || !tip) return;
  const p = path.getPointAtLength(v * path.getTotalLength());
  tip.setAttribute("transform", `translate(${p.x} ${p.y})`);
}

function offsetWithin(el: HTMLElement, container: HTMLElement) {
  let top = 0;
  let left = 0;
  let node: HTMLElement | null = el;
  while (node && node !== container) {
    top += node.offsetTop;
    left += node.offsetLeft;
    node = node.offsetParent as HTMLElement | null;
  }
  return { top, left };
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}
