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
// At the top of the page there is no trail yet, only the glowing dot drifting freely where it was
// born. When the visitor starts scrolling, the trail begins from wherever the dot is at that moment
// and the dot travels along it. Back at the top, it lets go and drifts again.

type Layout = { width: number; height: number; d: string };
type Point = { x: number; y: number };
type Table = { total: number; lens: number[]; ys: number[]; stops: number[] };
type Tip = { x: number; y: number; len: number };
// Where the dot let go of its drift, so the first stretch of trail starts there and still reaches
// the first section when the line's head would have.
type Release = { y0: number; off: number; until: number };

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
  const startRef = useRef<Point | null>(null); // the trail's start, once the dot has let go
  const anchorRef = useRef<Point | null>(null); // where the drifting dot drifts around
  const releaseRef = useRef<Release | null>(null);
  const freeRef = useRef(true);
  const firstStopY = useRef(0);
  const measureRef = useRef<() => void>(() => {});
  const [layout, setLayout] = useState<Layout | null>(null);
  const [stops, setStops] = useState<Point[]>([]);
  const reduce = useReducedMotion() ?? false;

  const { scrollY } = useScroll();
  const target = useMotionValue(0);
  const drawn = useSpring(target, { stiffness: 140, damping: 32, restDelta: 0.0005 });
  const full = useMotionValue(1);

  useMotionValueEvent(scrollY, "change", () =>
    target.set(progressFor(tableRef.current, freeRef.current && !reduce, releaseRef.current)),
  );
  useMotionValueEvent(drawn, "change", (v) => {
    tipBase.current =
      paint(tableRef.current, v, trackRef.current, headRef.current, stopRefs.current, false) ?? tipBase.current;
  });

  // The dot: drifting freely at the top of the page, riding the trail everywhere else.
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    let last = performance.now();
    let clock = 0; // seconds the dot has been drifting
    let lastFreeScroll = 0;
    const root = document.documentElement;

    let shown: Point | null = null; // where the dot was last drawn
    const place = (p: Point) => {
      shown = p;
      tipRef.current?.setAttribute("transform", `translate(${p.x} ${p.y})`);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const tip = tipRef.current;
      const scroll = window.scrollY;
      const w = window.innerWidth;
      const h = window.innerHeight;

      if (freeRef.current) {
        const anchor = anchorRef.current;
        if (root.dataset.intro !== "playing") clock += dt;
        let here: Point | null = null;
        if (anchor) {
          // It drifts around a center that eases from where it let go to the middle of the screen,
          // and the drift is never wider than the screen allows, so it always stays in view.
          const k = smooth(Math.min(1, clock / 3));
          const cx = anchor.x + (w / 2 - anchor.x) * k;
          const cy = anchor.y + (scroll + h / 2 - anchor.y) * k;
          const offset = drift(clock, w, h);
          const margin = 24;
          here = {
            x: Math.min(w - margin, Math.max(margin, cx + offset.x)),
            y: Math.min(scroll + h - margin, Math.max(scroll + 72, cy + offset.y)),
          };
        }
        if (here && root.dataset.intro === "done" && scroll >= 4) {
          // The visitor started scrolling: the trail is rebuilt to begin right where the dot is.
          // Until that new route is measured, there is no line at all, so the old one never flashes.
          freeRef.current = false;
          startRef.current = here;
          const y0 = lastFreeScroll + h * TRAIL_HEAD;
          releaseRef.current = { y0, off: here.y - y0, until: firstStopY.current };
          tableRef.current = null;
          tipBase.current = { ...here, len: 0 };
          target.jump(0);
          drawn.jump(0);
          measureRef.current();
        } else {
          lastFreeScroll = scroll;
          if (here) place(here);
        }
      } else if (scroll < 4) {
        // Back at the very top: the line goes at once and the dot drifts again from where it is.
        anchorRef.current = shown ?? (tipBase.current && { x: tipBase.current.x, y: tipBase.current.y });
        clock = 0;
        freeRef.current = true;
      } else if (tipBase.current) {
        place(tipBase.current);
      }

      if (tip) tip.style.opacity = "1";
      // No line while the dot drifts, or while its new route is being measured.
      const line = freeRef.current || !tableRef.current ? "0" : "1";
      if (headRef.current) headRef.current.style.opacity = line;
      if (trailRef.current) trailRef.current.style.opacity = line;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [reduce, target, drawn]);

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
      const born: Point = { x: s.left + start.offsetWidth / 2, y: s.top };
      if (!anchorRef.current) anchorRef.current = born;
      const from = startRef.current ?? born;
      let prev: [number, number] = [from.x, from.y];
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

      firstStopY.current = points[0].y;
      setStops(points);
      setLayout({ width, height: container.scrollHeight, d });
    };

    measureRef.current = measure;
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
    target.set(reduce ? 1 : progressFor(table, freeRef.current, releaseRef.current));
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
  const start = smooth(Math.min(1, t / 2.5));
  const ax = Math.min(width * 0.3, 320);
  const ay = Math.min(height * 0.16, 130);
  const x = ax * (0.6 * Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.53)) + 3 * Math.sin(t * 2.1);
  const y = ay * (0.55 * Math.sin(t * 0.27) - 0.45 * Math.sin(t * 0.44)) + 3 * Math.cos(t * 1.7);
  return { x: x * start, y: y * start };
}

function smooth(x: number) {
  return x * x * (3 - 2 * x);
}

function progressFor(table: Table | null, free: boolean, release: Release | null) {
  if (!table || free) return 0;
  let y = window.scrollY + window.innerHeight * TRAIL_HEAD;
  if (release) {
    // Start from the dot, then ease the offset away so the head is back in step by the first section.
    const span = release.until - release.y0;
    const k = span > 0 ? Math.min(1, Math.max(0, 1 - (y - release.y0) / span)) : 0;
    y += release.off * k;
  }
  return lengthAtY(table.lens, table.ys, y) / table.total;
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
