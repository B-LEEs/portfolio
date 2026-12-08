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

// The trail. It starts at [data-trail-start], visits every [data-trail-stop] (running down a lane
// beside it, never through its text), swings across the empty space between sections, and ends at
// [data-trail-end]. It draws itself as you scroll: the head is bright, the trail behind it dilutes.
// At the top of the page the glowing dot isn't on the trail yet: it drifts freely around where it
// was born, and glides onto the trail once the visitor starts scrolling.

type Layout = { width: number; height: number; d: string };
type Point = { x: number; y: number };
type Table = { total: number; lens: number[]; ys: number[]; stops: number[] };
type Tip = { x: number; y: number; len: number };

// The line's head sits this far down the screen; sections light up when their top reaches it.
export const TRAIL_HEAD = 0.6;
const HEAD_PX = 260;

export function Squiggle() {
  const svgRef = useRef<SVGSVGElement>(null);
  const trackRef = useRef<SVGPathElement>(null);
  const headRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGGElement>(null);
  const stopRefs = useRef<(SVGGElement | null)[]>([]);
  const tableRef = useRef<Table | null>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const tipBase = useRef<Tip | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [stops, setStops] = useState<Point[]>([]);
  const reduce = useReducedMotion() ?? false;

  const { scrollY } = useScroll();
  const target = useMotionValue(0);
  const drawn = useSpring(target, { stiffness: 140, damping: 32, restDelta: 0.0005 });
  const full = useMotionValue(1);

  useMotionValueEvent(scrollY, "change", () => target.set(progressFor(tableRef.current)));
  useMotionValueEvent(drawn, "change", (v) => {
    tipBase.current = paint(tableRef.current, v, trackRef.current, headRef.current, stopRefs.current, false);
  });

  // The dot: free at the top of the page, on the trail everywhere else.
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    let last = performance.now();
    let freedom = 1; // 1 = drifting freely, 0 = riding the trail
    let clock = 0; // seconds the dot has been free to drift since it was born
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const born = document.documentElement.dataset.intro !== "playing";
      const want = window.scrollY < 4 ? 1 : 0;
      // Let go of the trail slowly; catch it quickly once the visitor scrolls.
      freedom += (want - freedom) * (1 - Math.exp(-dt * (want ? 0.9 : 5)));
      if (born) clock += dt;

      const base = tipBase.current;
      const tip = tipRef.current;
      if (base && tip) {
        const { x, y } = drift(clock, window.innerWidth, window.innerHeight);
        tip.setAttribute("transform", `translate(${base.x + x * freedom} ${base.y + y * freedom})`);
        tip.style.opacity = base.len > 1 || freedom > 0.01 ? "1" : "0";
        // While the dot wanders, the line waits for it.
        const line = `${Math.max(0, 1 - freedom * 1.4)}`;
        if (headRef.current) headRef.current.style.opacity = line;
        if (trailRef.current) trailRef.current.style.opacity = line;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  // Measure the page and build the route.
  useEffect(() => {
    const container = svgRef.current?.parentElement;
    if (!container) return;

    const measure = () => {
      const start = container.querySelector<HTMLElement>("[data-trail-start]");
      const end = container.querySelector<HTMLElement>("[data-trail-end]");
      const stopEls = [...container.querySelectorAll<HTMLElement>("[data-trail-stop]")];
      if (!start || !end) return;

      const width = container.clientWidth;
      const mobile = width < 640;
      const amp = mobile ? 5 : 9;
      const s = offsetWithin(start, container);
      const e = offsetWithin(end, container);
      let prev: [number, number] = [s.left + start.offsetWidth / 2, s.top + start.offsetHeight];
      let d = `M ${prev[0]} ${prev[1]}`;
      const points: Point[] = [];

      stopEls.forEach((el) => {
        const o = offsetWithin(el, container);
        const left = o.left;
        const right = o.left + el.offsetWidth;
        const top = o.top;
        const bottom = o.top + el.offsetHeight;
        // The trail runs down the outer edge: left of a left-hand section, right of a right-hand one.
        const onLeft = mobile || el.dataset.trailStop !== "right";
        const lane = onLeft ? left - Math.min(72, left * 0.5) : right + Math.min(72, (width - right) * 0.5);
        d += connect(prev, [lane, top], amp);
        d += lanePath(lane, top, bottom, amp);
        points.push({ x: lane, y: top });
        prev = [lane, bottom];
      });

      const endPoint: [number, number] = [e.left + end.offsetWidth / 2, e.top];
      d += connect(prev, endPoint, amp);
      points.push({ x: endPoint[0], y: endPoint[1] });

      setStops(points);
      setLayout({ width, height: container.scrollHeight, d });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Once the path is on the page, map its length to page height so the head tracks the scroll.
  useEffect(() => {
    const path = trackRef.current;
    if (!path || !layout) return;
    const total = path.getTotalLength();
    const samples = 800;
    const lens: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const len = (total * i) / samples;
      lens.push(len);
      ys.push(path.getPointAtLength(len).y);
    }
    const table: Table = { total, lens, ys, stops: stops.map((p) => lengthAtY(lens, ys, p.y)) };
    tableRef.current = table;
    target.set(reduce ? 1 : progressFor(table));
    tipBase.current = paint(table, reduce ? 1 : drawn.get(), path, headRef.current, stopRefs.current, reduce);
  }, [layout, stops, reduce, target, drawn]);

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
            <linearGradient id="trail-gradient" x1="0" y1="0" x2="0" y2={layout.height} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-2)" />
            </linearGradient>
            <filter id="trail-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* The whole route, invisible: only used to measure where the dot goes */}
          <path ref={trackRef} d={layout.d} stroke="none" />

          {/* The ground already covered: diluted */}
          <motion.path
            ref={trailRef}
            d={layout.d}
            stroke="url(#trail-gradient)"
            strokeOpacity={0.3}
            strokeWidth={2}
            strokeLinecap="round"
            style={{ pathLength: reduce ? full : drawn }}
          />

          {/* The head: a bright stretch right behind the dot */}
          {!reduce && (
            <path
              ref={headRef}
              d={layout.d}
              stroke="url(#trail-gradient)"
              strokeWidth={3}
              strokeLinecap="round"
              filter="url(#trail-glow)"
              strokeDasharray="0 100000"
            />
          )}

          {/* Waypoints: one where the trail meets each section */}
          {stops.map((p, i) => (
            <g
              key={i}
              ref={(el) => {
                stopRefs.current[i] = el;
              }}
              transform={`translate(${p.x} ${p.y})`}
              className="trail-stop"
            >
              <circle r={18} fill="var(--accent)" className="trail-stop-glow" />
              <circle r={6} strokeWidth={1.5} className="trail-stop-ring" />
            </g>
          ))}

          {!reduce && (
            <g ref={tipRef} data-trail-tip style={{ opacity: 0 }}>
              <circle r={12} fill="var(--accent-2)" opacity={0.2} />
              <circle r={4.5} fill="white" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

// Draw the bright head, light up the waypoints that have been reached, and say where the dot belongs.
function paint(
  table: Table | null,
  v: number,
  track: SVGPathElement | null,
  head: SVGPathElement | null,
  stopEls: (SVGGElement | null)[],
  reduce: boolean,
): Tip | null {
  if (!table || !track) return null;
  const len = v * table.total;
  if (head) {
    const h = Math.min(len, HEAD_PX);
    head.setAttribute("stroke-dasharray", `${h} ${table.total + HEAD_PX}`);
    head.setAttribute("stroke-dashoffset", `${-(len - h)}`);
  }
  table.stops.forEach((stopLen, i) => {
    stopEls[i]?.toggleAttribute("data-reached", reduce || len >= stopLen - 2);
  });
  const p = track.getPointAtLength(len);
  return { x: p.x, y: p.y, len };
}

// A slow, wandering drift: a few overlapping waves, so it never quite repeats. It starts from
// rest at the dot's birthplace and eases into motion over the first couple of seconds.
function drift(t: number, width: number, height: number) {
  const ease = Math.min(1, t / 2.5);
  const start = ease * ease * (3 - 2 * ease);
  const ax = Math.min(width * 0.3, 320);
  const ay = Math.min(height * 0.16, 130);
  const x = ax * (0.6 * Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.53)) + 3 * Math.sin(t * 2.1);
  const y = ay * (0.55 * Math.sin(t * 0.27) - 0.45 * Math.sin(t * 0.44)) + 3 * Math.cos(t * 1.7);
  return { x: x * start, y: y * start };
}

function progressFor(table: Table | null) {
  if (!table) return 0;
  const headY = window.scrollY + window.innerHeight * TRAIL_HEAD;
  return lengthAtY(table.lens, table.ys, headY) / table.total;
}

// The route only ever moves downward, so y -> length is a simple lookup.
function lengthAtY(lens: number[], ys: number[], y: number) {
  if (y <= ys[0]) return 0;
  if (y >= ys[ys.length - 1]) return lens[lens.length - 1];
  let lo = 0;
  let hi = ys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ys[mid] < y) lo = mid;
    else hi = mid;
  }
  const t = ys[hi] === ys[lo] ? 0 : (y - ys[lo]) / (ys[hi] - ys[lo]);
  return lens[lo] + t * (lens[hi] - lens[lo]);
}

// A smooth swing through the empty space between two sections. It leaves and arrives
// vertically and stays between `a` and `b` in height, so it can't cut through text.
function connect(a: [number, number], b: [number, number], amp: number) {
  const [x0, y0] = a;
  const [x1, y1] = b;
  if (Math.abs(x1 - x0) < 4) return lanePath(x0, y0, y1, amp);
  const pull = (y1 - y0) * 0.6;
  return ` C ${x0} ${y0 + pull} ${x1} ${y1 - pull} ${x1} ${y1}`;
}

// A gently wiggling run down a lane beside a section.
function lanePath(x: number, top: number, bottom: number, amp: number) {
  const span = bottom - top;
  const wave = 200;
  const ease = Math.max(1, Math.min(70, span / 2));
  let d = "";
  for (let t = 10; t < span; t += 10) {
    const env = Math.min(1, t / ease, (span - t) / ease);
    d += ` L ${(x + amp * env * Math.sin((2 * Math.PI * t) / wave)).toFixed(2)} ${top + t}`;
  }
  return d + ` L ${x} ${bottom}`;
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
