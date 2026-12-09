"use client";

import { useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { P, PX, bayer, galaxyHome, set, sparkle, sunSpot, type Frame } from "./pixel";

// The trail, drawn as pixel art. It starts at [data-trail-start], visits every [data-trail-stop]
// (running down a lane beside it, never through its text), swings across the empty space between
// sections, and ends at [data-trail-end]. It draws itself as you scroll: a bright head right behind
// the dot, a dimmer stream behind that, and a diamond lighting up at each section it reaches.
// At the top of the page there is no trail yet, only the glowing dot drifting freely where it was
// born. When the visitor starts scrolling, the trail begins from wherever the dot is at that moment
// and the dot travels along it. Back at the top, it lets go and drifts again.

type Point = { x: number; y: number };
// The route, sampled every STEP pixels along its length. It only ever moves down the page, so the
// samples also map page height to length.
type Table = { total: number; sx: Float32Array; sy: Float32Array; stops: number[] };
// Where the dot let go of its drift, so the first stretch of trail starts there and still reaches
// the first section when the line's head would have.
type Release = { y0: number; off: number; until: number };

// The line's head sits this far down the screen; sections light up when their top reaches it.
export const TRAIL_HEAD = 0.6;
const HEAD_PX = 220;
const STEP = 1.5;

export function Squiggle() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<Table | null>(null);
  const stopsRef = useRef<Point[]>([]);
  const startRef = useRef<Point | null>(null); // the trail's start, once the dot has let go
  const anchorRef = useRef<Point | null>(null); // where the drifting dot drifts around
  const releaseRef = useRef<Release | null>(null);
  const freeRef = useRef(true);
  const firstStopY = useRef(0);
  const measureRef = useRef<() => void>(() => {});
  const reduce = useReducedMotion() ?? false;

  const { scrollY } = useScroll();
  const target = useMotionValue(0);
  const drawn = useSpring(target, { stiffness: 140, damping: 32, restDelta: 0.0005 });

  useMotionValueEvent(scrollY, "change", () =>
    target.set(progressFor(tableRef.current, freeRef.current && !reduce, releaseRef.current)),
  );

  // Every frame: move the dot (drifting, or riding the trail) and draw the trail, waypoints and dot.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const root = document.documentElement;
    let raf = 0;
    let last = performance.now();
    let clock = 0; // seconds the dot has been drifting
    let lastFreeScroll = 0;
    let shown: Point | null = null; // where the dot was last drawn (page coordinates)
    let image: ImageData | null = null;
    let frame: Frame = { buf: new Uint32Array(0), w: 0, h: 0 };
    if (reduce) freeRef.current = false;

    // The canvas covers the whole page and scrolls with it, so the line moves in step with the text
    // even when a phone scrolls faster than the page can redraw. Each frame only a band around the
    // screen is redrawn (plus last frame's band, to wipe what moved out of it).
    const container = canvas.parentElement!;
    let band: [number, number] | null = null;
    const size = () => {
      const w = Math.ceil(container.clientWidth / PX);
      const h = Math.ceil(container.offsetHeight / PX);
      if (w === frame.w && h === frame.h) return;
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w * PX}px`;
      canvas.style.height = `${h * PX}px`;
      image = ctx.createImageData(w, h);
      frame = { buf: new Uint32Array(image.data.buffer), w, h };
      band = null;
    };
    size();
    const pageObserver = new ResizeObserver(size);
    pageObserver.observe(container);

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const scroll = window.scrollY;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const table = tableRef.current;
      const len = table ? (reduce ? table.total : drawn.get() * table.total) : 0;
      const onTrail = table ? pointAt(table, len) : null;

      // Until the page appears, the dot waits where the opening's sun is: the sun becomes the dot.
      if (root.dataset.intro === "playing" && sunSpot.known) {
        anchorRef.current = { x: sunSpot.x, y: sunSpot.y + scroll };
      }

      if (freeRef.current) {
        const anchor = anchorRef.current;
        if (root.dataset.intro !== "playing") clock += dt;
        let here: Point | null = null;
        if (anchor) {
          // It drifts around a center that eases from where it let go to the middle of the screen,
          // and the drift is never wider than the screen allows, so it always stays in view.
          const k = smooth(Math.min(1, clock / 3));
          const cx = anchor.x + (w / 2 - anchor.x) * k;
          // Measured against the scroll from while it was free, so a big first scroll can't drag it down.
          const top = lastFreeScroll;
          const cy = anchor.y + (top + h / 2 - anchor.y) * k;
          const offset = drift(clock, w, h);
          const margin = 24;
          here = {
            x: Math.min(w - margin, Math.max(margin, cx + offset.x)),
            y: Math.min(top + h - margin, Math.max(top + 72, cy + offset.y)),
          };
        }
        if (here && root.dataset.intro === "done" && scroll >= 4) {
          // The visitor started scrolling: the trail is rebuilt, at once, to begin right where the dot is.
          freeRef.current = false;
          startRef.current = here;
          const y0 = lastFreeScroll + h * TRAIL_HEAD;
          releaseRef.current = { y0, off: here.y - y0, until: firstStopY.current };
          target.jump(0);
          drawn.jump(0);
          measureRef.current();
        } else {
          lastFreeScroll = scroll;
        }
        if (here) shown = here;
      } else if (!reduce && scroll < 4) {
        // Back at the very top: the line goes at once and the dot drifts again from where it is.
        anchorRef.current = shown ?? onTrail;
        clock = 0;
        freeRef.current = true;
      } else if (onTrail) {
        shown = onTrail;
      }

      // Draw the band of rows from a screen above to a screen below what's in view, starting on a
      // multiple of 4 rows so the dithering lines up the same every frame.
      const top = Math.max(0, Math.floor((scroll - h) / PX / 4) * 4);
      const bottom = Math.min(frame.h, Math.ceil((scroll + 2 * h) / PX));
      const r0 = band ? Math.min(top, band[0]) : 0;
      const r1 = band ? Math.max(bottom, band[1]) : frame.h;
      band = [top, bottom];
      if (r1 > r0) {
        // A view of just those rows; drawing into it at an offset of r0 rows is drawing on the page.
        const view: Frame = { buf: frame.buf.subarray(r0 * frame.w, r1 * frame.w), w: frame.w, h: r1 - r0 };
        const off = r0 * PX;
        view.buf.fill(0);
        const lineOn = !freeRef.current && table;
        if (lineOn) drawTrail(view, table, len, off, now / 1000);
        if (table) {
          stopsRef.current.forEach((p, i) =>
            drawStop(view, p, off, !!lineOn && len >= table.stops[i] - 2, now / 1000),
          );
        }
        if (shown && !reduce) {
          const pulse = 0.5 + 0.5 * Math.sin(now / 260);
          sparkle(view, Math.round(shown.x / PX), Math.round((shown.y - off) / PX), 3 + Math.round(pulse * 2));
        }
        if (image) ctx.putImageData(image, 0, 0, 0, r0, frame.w, r1 - r0);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      pageObserver.disconnect();
    };
  }, [reduce, target, drawn]);

  // Measure the page and build the route. It's plain arithmetic (no browser measuring of SVG paths),
  // so rebuilding it the moment the visitor starts scrolling costs next to nothing.
  useEffect(() => {
    const container = canvasRef.current?.parentElement;
    if (!container) return;

    // Where the markers sit on the page. Reading this makes the browser finish its layout, so it's
    // only done when the page's size changes, never as part of scrolling.
    type Box = { left: number; top: number; width: number; height: number; right?: boolean };
    let layout: { width: number; start: Box; end: Box; stops: Box[] } | null = null;
    const box = (el: HTMLElement): Box => ({ ...offsetWithin(el, container), width: el.offsetWidth, height: el.offsetHeight });
    const read = () => {
      const start = container.querySelector<HTMLElement>("[data-trail-start]");
      const end = container.querySelector<HTMLElement>("[data-trail-end]");
      if (!start || !end) return;
      layout = {
        width: container.clientWidth,
        start: box(start),
        end: box(end),
        stops: [...container.querySelectorAll<HTMLElement>("[data-trail-stop]")].map((el) => ({
          ...box(el),
          right: el.dataset.trailStop === "right",
        })),
      };
    };

    // Builds the route from the last reading: plain arithmetic, cheap enough to run the moment the
    // visitor starts scrolling.
    const measure = () => {
      if (!layout) read();
      if (!layout) return;
      const { width, start: s, end: e } = layout;
      const mobile = width < 640;
      const amp = mobile ? 5 : 9;
      // Without the opening, the dot starts in the galaxy's core and drifts out from there.
      if (!anchorRef.current) anchorRef.current = galaxyHome(window.innerWidth, window.innerHeight);
      const from = startRef.current ?? { x: s.left + s.width / 2, y: s.top };
      const route: Point[] = [from];
      let prev: Point = from;
      const points: Point[] = [];

      layout.stops.forEach((o) => {
        const left = o.left;
        const right = o.left + o.width;
        const top = o.top;
        const bottom = o.top + o.height;
        // The trail runs down the outer edge: left of a left-hand section, right of a right-hand one.
        const onLeft = mobile || !o.right;
        const lane = onLeft ? left - Math.min(72, left * 0.5) : right + Math.min(72, (width - right) * 0.5);
        connect(route, prev, { x: lane, y: top }, amp);
        lanePath(route, lane, top, bottom, amp);
        points.push({ x: lane, y: top });
        prev = { x: lane, y: bottom };
      });

      const endPoint = { x: e.left + e.width / 2, y: e.top };
      connect(route, prev, endPoint, amp);
      points.push(endPoint);

      const { total, sx, sy } = resample(route);
      const table: Table = { total, sx, sy, stops: [] };
      table.stops = points.map((p) => lengthAtY(table, p.y));
      firstStopY.current = points[0].y;
      stopsRef.current = points;
      tableRef.current = table;
      target.set(reduce ? 1 : progressFor(table, freeRef.current, releaseRef.current));
    };

    measureRef.current = measure;
    measure();
    // Only real layout changes (the page's own size) rebuild the route; the phone's address bar
    // coming and going doesn't move anything on the page.
    const observer = new ResizeObserver(() => {
      read();
      measure();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [reduce, target]);

  return <canvas ref={canvasRef} aria-hidden className="pixelated pointer-events-none absolute left-0 top-0 z-0" />;
}

function pointAt(table: Table, len: number): Point {
  const i = Math.max(0, Math.min(table.sx.length - 1, Math.round(len / STEP)));
  return { x: table.sx[i], y: table.sy[i] };
}

// The trail: a dim blue stream, brightening into an icy head right behind the dot.
function drawTrail(f: Frame, table: Table, len: number, scroll: number, secs: number) {
  const { sx, sy } = table;
  const end = Math.min(sx.length - 1, Math.floor(len / STEP));
  // The route only goes downward, so skip straight to the part that's on screen.
  let i = firstAtOrBelow(sy, scroll - 20);
  let lastX = -1;
  let lastY = -1;
  for (; i <= end; i++) {
    const y = sy[i] - scroll;
    if (y > f.h * PX + 20) break;
    const px = Math.floor(sx[i] / PX);
    const py = Math.floor(y / PX);
    if (px === lastX && py === lastY) continue;
    lastX = px;
    lastY = py;
    const behind = len - i * STEP;
    if (behind < HEAD_PX) {
      const k = behind / HEAD_PX;
      set(f, px, py, k < 0.12 ? P.white : k < 0.45 ? P.ice : P.blue3);
      // A dithered glow on both sides of the head
      for (const [gx, gy] of [
        [px - 1, py],
        [px + 1, py],
      ]) {
        if (bayer(gx, gy) < (1 - k) * 0.9 && !f.buf[gy * f.w + gx]) set(f, gx, gy, P.blue2);
      }
    } else {
      set(f, px, py, P.blue2);
      if (bayer(px + 1, py) < 0.25) set(f, px + 1, py, P.blue1);
      // Specks of dust glinting along the stream
      const glint = (px * 7 + py * 13) % 29 === 0 && Math.sin(secs * 2 + px) > 0.3;
      if (glint) set(f, px + 1, py, P.purple2);
    }
  }
}

// A diamond where the trail meets each section: dim until reached, then pink with a twinkle.
function drawStop(f: Frame, p: Point, scroll: number, reached: boolean, secs: number) {
  const x = Math.round(p.x / PX);
  const y = Math.round((p.y - scroll) / PX);
  if (y < -10 || y > f.h + 10) return;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d > 3) continue;
      if (!reached) {
        if (d === 3) set(f, x + dx, y + dy, P.purple2);
        else if (d < 3) set(f, x + dx, y + dy, P.space);
        continue;
      }
      set(f, x + dx, y + dy, d === 3 ? P.blush : d === 0 ? P.white : P.pink);
    }
  }
  if (reached) {
    const arm = 4 + Math.round((0.5 + 0.5 * Math.sin(secs * 2.4 + p.y)) * 2);
    for (let i = 4; i <= arm; i++) {
      const color = i === 4 ? P.pink : P.magenta1;
      set(f, x + i, y, color);
      set(f, x - i, y, color);
      set(f, x, y + i, color);
      set(f, x, y - i, color);
    }
  }
}

function firstAtOrBelow(sy: Float32Array, y: number) {
  let lo = 0;
  let hi = sy.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sy[mid] < y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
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
  return lengthAtY(table, y) / table.total;
}

// The route only ever moves downward, so y -> length is a simple lookup.
function lengthAtY(table: Table, y: number) {
  const { sy } = table;
  if (y <= sy[0]) return 0;
  if (y >= sy[sy.length - 1]) return table.total;
  const i = firstAtOrBelow(sy, y);
  const span = sy[i] - sy[i - 1];
  const t = span > 0 ? (y - sy[i - 1]) / span : 0;
  return Math.min(table.total, (i - 1 + t) * STEP);
}

// A smooth swing through the empty space between two sections. It leaves and arrives
// vertically and stays between `a` and `b` in height, so it can't cut through text.
function connect(route: Point[], a: Point, b: Point, amp: number) {
  if (Math.abs(b.x - a.x) < 4) return lanePath(route, a.x, a.y, b.y, amp);
  const pull = (b.y - a.y) * 0.6;
  const n = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    // A cubic Bezier from a to b with vertical handles
    const x = u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x;
    const y = u * u * u * a.y + 3 * u * u * t * (a.y + pull) + 3 * u * t * t * (b.y - pull) + t * t * t * b.y;
    route.push({ x, y });
  }
}

// A gently wiggling run down a lane beside a section.
function lanePath(route: Point[], x: number, top: number, bottom: number, amp: number) {
  const span = bottom - top;
  const wave = 200;
  const ease = Math.max(1, Math.min(70, span / 2));
  for (let t = 10; t < span; t += 10) {
    const env = Math.min(1, t / ease, (span - t) / ease);
    route.push({ x: x + amp * env * Math.sin((2 * Math.PI * t) / wave), y: top + t });
  }
  route.push({ x, y: bottom });
}

// Re-space the route's points evenly along its length.
function resample(route: Point[]) {
  const cum = [0];
  for (let i = 1; i < route.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y));
  }
  const total = Math.max(cum[cum.length - 1], 0.001);
  const n = Math.ceil(total / STEP) + 1;
  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  let seg = 1;
  for (let i = 0; i < n; i++) {
    const len = Math.min(total, i * STEP);
    while (seg < route.length - 1 && cum[seg] < len) seg++;
    const a = route[seg - 1] ?? route[0];
    const b = route[seg] ?? route[0];
    const span = cum[seg] - cum[seg - 1];
    const t = span > 0 ? (len - cum[seg - 1]) / span : 0;
    sx[i] = a.x + (b.x - a.x) * t;
    sy[i] = a.y + (b.y - a.y) * t;
  }
  return { total, sx, sy };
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
