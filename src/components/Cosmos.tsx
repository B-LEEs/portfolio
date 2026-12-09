"use client";

import { useEffect, useRef } from "react";
import { P, PX, bayer, galaxyHome, set, sparkle, sunSpot, type Frame } from "./pixel";

// The universe behind the page, drawn as pixel art: a dithered spiral galaxy turning above the
// home screen, drifting nebula dust, twinkling stars and sparkles, shooting stars streaking down
// the sky, and a planet with a glowing rim that rises at the bottom of the page.
//
// On load, like a loading screen: the view starts close up on a dark star in one of the galaxy's
// arms. It flickers and flares to life, glowing the same icy white as the trail's dot, then the view zooms out until the sun is a single star and the whole galaxy has
// settled into place around it. Then the page fades in and the sun becomes the trail's dot. The page can't be scrolled until it's over (see
// globals.css). The layout's inline script decides beforehand whether it plays (not with reduced
// motion, or when the link points into the page).

type Star = { x: number; y: number; layer: number; base: number; phase: number; speed: number; pink: boolean };
type Spark = { x: number; y: number; phase: number; speed: number };
type Meteor = { x: number; y: number; speed: number; len: number; age: number; life: number };

const LAYERS = [
  { density: 0.00018, flow: 2 },
  { density: 0.00007, flow: 4 },
  { density: 0.000018, flow: 7 },
];

// The opening's timeline, in milliseconds.
const IGNITE = 1100; // the star flickers to life
const HOLD = 1300; // then the view starts pulling back
const ZOOM = 4000; // the zoom out has finished; the page starts fading in
const END = 4600; // scrolling is allowed

// The sun: where it sits in the galaxy (face-on, in units of the galaxy's radius, on an arm) and
// its radius in art pixels once the galaxy is at home size.
const SUN = { u: 0.1376, v: 0.5325, radius: 0.9 };

// The galaxy, as a face-on density map computed once (in units of its radius, -EXTENT..EXTENT).
const TEX = 320;
const EXTENT = 1.2;
const TILT = -0.42;
const FLAT = 0.42;

// Galaxy colors, dark to light: blue-violet in the arms, magenta toward the core.
const OUTER = [0, P.dust3, P.purple1, P.purple2, P.blue2, P.blue3, P.ice, P.white];
const INNER = [0, P.purple1, P.purple3, P.violet, P.magenta1, P.magenta2, P.pink, P.blush];
const LEVELS = [0.07, 0.14, 0.23, 0.35, 0.49, 0.67, 0.9];
// The 4x4 ordered-dither table, indexed [row * 4 + column] (same values as bayer()).
const BAYER_ROW = Array.from({ length: 16 }, (_, i) => bayer(i & 3, i >> 2));
const STAR = [P.purple2, P.blue3, P.ice, P.white];
const STAR_PINK = [P.violet, P.magenta2, P.pink, P.blush];
const METEOR = [P.white, P.white, P.ice, P.ice, P.blue3, P.blue3, P.blue2, P.blue1];
const DIR = { x: -0.55, y: 0.835 }; // shooting stars fall from the upper right to the lower left

export function Cosmos() {
  const skyRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const galaxyRef = useRef<HTMLCanvasElement>(null);
  const planetRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const sky = skyRef.current?.getContext("2d");
    const gal = galaxyRef.current?.getContext("2d");
    const pla = planetRef.current?.getContext("2d");
    const page = pageRef.current;
    if (!sky || !gal || !pla || !page) return;

    // Three layers, so that nothing has to be redrawn just because the page scrolled (on phones the
    // page scrolls on its own fast thread, and anything redrawn from the scroll position trails
    // behind it):
    // - the sky (dust, stars, shooting stars) is fixed behind everything and ignores the scroll;
    // - the galaxy sits at the top of the page and the planet at the bottom, each on a canvas that
    //   scrolls with the page like any other element.
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const galaxy = makeGalaxy();
    let width = 0;
    let height = 0;
    const layers = {
      sky: { ctx: sky, frame: { buf: new Uint32Array(0), w: 0, h: 0 } as Frame, image: null as ImageData | null },
      gal: { ctx: gal, frame: { buf: new Uint32Array(0), w: 0, h: 0 } as Frame, image: null as ImageData | null },
      pla: { ctx: pla, frame: { buf: new Uint32Array(0), w: 0, h: 0 } as Frame, image: null as ImageData | null },
    };
    let stars: Star[] = [];
    let sparks: Spark[] = [];
    let nebula = new Float32Array(0);
    let nw = 0;
    let backdrop = new Uint32Array(0);
    let backdropKey = "";
    let sprite: Sprite | null = null;
    let spriteStep = 0;
    let spriteRadius = 0;
    let galaxyDirty = true;
    const meteors: Meteor[] = [];
    let nextMeteor = 1500;
    let raf = 0;
    let last = 0;

    let intro = root.dataset.intro === "playing";
    let introStart = 0;
    if (intro) window.scrollTo(0, 0);

    const resizeLayer = (layer: (typeof layers)["sky"], canvas: HTMLCanvasElement, w: number, h: number) => {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w * PX}px`;
      canvas.style.height = `${h * PX}px`;
      layer.image = layer.ctx.createImageData(w, h);
      layer.frame = { buf: new Uint32Array(layer.image.data.buffer), w, h };
    };

    // The page's height, kept up to date by an observer instead of asked for every frame (asking
    // forces the browser to finish laying the page out right then). The planet sits at the bottom.
    let pageHeight = 0;
    const placePlanet = () => {
      pageHeight = document.body.offsetHeight;
      page.style.height = `${pageHeight}px`;
      const canvas = planetRef.current;
      if (canvas) canvas.style.top = `${pageHeight - layers.pla.frame.h * PX}px`;
    };

    const build = () => {
      // On phones the address bar shows and hides while scrolling, which fires "resize" with only
      // the height changed. Rebuilding then would stall the scroll, so the canvases only ever grow
      // to the tallest the screen has been, and only a new width rebuilds them.
      const sameWidth = window.innerWidth === width;
      if (sameWidth && window.innerHeight <= height) return;
      const keep = stars.length > 0 && sameWidth;
      width = window.innerWidth;
      height = sameWidth ? Math.max(height, window.innerHeight) : window.innerHeight;
      const w = Math.ceil(width / PX);
      const h = Math.ceil(height / PX);
      resizeLayer(layers.sky, skyRef.current!, w, h);
      resizeLayer(layers.gal, galaxyRef.current!, w, h);
      resizeLayer(layers.pla, planetRef.current!, w, h);
      nebula = makeNebula(w + 48, h + 48);
      nw = w + 48;
      backdropKey = "";
      galaxyDirty = true;
      // The planet never changes, so it's drawn once.
      drawPlanet(layers.pla.frame, width, height);
      layers.pla.ctx.putImageData(layers.pla.image!, 0, 0);
      placePlanet();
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
        galaxyDirty = true; // one last redraw without the sun
        root.dataset.intro = "done";
      }
      const playing = intro && t < ZOOM;
      const secs = reduce ? 0 : time / 1000;
      const frame = layers.sky.frame;
      const { buf, w, h } = frame;

      // 0 = close up on the sun, 1 = the galaxy at home among the stars. The zoom is exponential,
      // so every moment of the pull-back feels the same speed.
      const k = playing ? easeInOutCubic((t - HOLD) / (ZOOM - HOLD)) : 1;
      const zoomFrom = (0.32 * Math.min(w, h)) / SUN.radius;
      const zoom = Math.exp(Math.log(zoomFrom) * (1 - k));
      const turn = secs * 0.05 + (1 - k) * 1.2;

      // The galaxy's home spot at the top of the page, and the sun in it.
      const home = galaxyHome(width, height);
      const homeX = home.x / PX;
      const homeY = home.y / PX;
      const homeRadius = home.radius / PX;
      const sunHome = galaxyPoint(SUN.u, SUN.v, turn, homeRadius);
      // While zooming, the sun slides from the middle of the screen to its home, and the galaxy
      // is placed around it. (The page can't scroll during the opening, so page = screen.)
      const sunX = w / 2 + (homeX + sunHome.x - w / 2) * k;
      const sunY = h / 2 + (homeY + sunHome.y - h / 2) * k;
      const radius = homeRadius * zoom;
      const offset = galaxyPoint(SUN.u, SUN.v, turn, radius);
      const gx = sunX - offset.x;
      const gy = sunY - offset.y;
      // The galaxy only shows once the view has pulled back far enough to see it as a whole.
      const galaxyShown = clamp((Math.log(40) - Math.log(zoom)) / (Math.log(40) - Math.log(2.5)));
      if (intro) {
        sunSpot.x = sunX * PX;
        sunSpot.y = sunY * PX;
        sunSpot.known = true;
      }

      // ---- The sky ----
      // The dust clouds drift by whole pixels and breathe slowly, so most frames they look exactly
      // like the last one: they're painted once into a backdrop and copied, and only repainted when
      // they've actually moved.
      const ox = 24 + Math.round(20 * Math.sin(secs / 37));
      const oy = 24 + Math.round(20 * Math.cos(secs / 51));
      const breathe = Math.round((0.05 * Math.sin(secs * 0.35) - (1 - k) * 0.8) * 200) / 200;
      const key = `${ox},${oy},${breathe}`;
      if (key !== backdropKey || backdrop.length !== buf.length) {
        if (backdrop.length !== buf.length) backdrop = new Uint32Array(buf.length);
        backdrop.fill(P.space);
        drawNebula({ buf: backdrop, w, h }, nebula, nw, ox, oy, breathe);
        backdropKey = key;
      }
      buf.set(backdrop);

      // Stars: flowing slowly sideways and twinkling. While zooming out they stream in toward the
      // sun, as if the view were flying backwards.
      const spread = 1 + Math.log(zoom) * 0.45;
      for (const s of stars) {
        const { flow } = LAYERS[s.layer];
        let x = mod(s.x + secs * flow, width) / PX;
        let y = s.y / PX;
        if (playing) {
          const fly = spread * (1 + s.layer * 0.2 * (spread - 1));
          x = sunX + (x - sunX) * fly;
          y = sunY + (y - sunY) * fly;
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
        let y = s.y / PX;
        if (playing) {
          x = sunX + (x - sunX) * spread;
          y = sunY + (y - sunY) * spread;
        }
        const pulse = 0.5 + 0.5 * Math.sin(s.phase + secs * s.speed);
        sparkle(frame, x | 0, y | 0, Math.round(pulse * 3));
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
      sky.putImageData(layers.sky.image!, 0, 0);

      // ---- The galaxy (and the opening's sun) ----
      const g = layers.gal.frame;
      if (intro) {
        g.buf.fill(0);
        if (galaxyShown >= 1 && k === 1) blitGalaxy(g, turn, radius, gx, gy);
        else if (galaxyShown > 0) drawGalaxy(g, galaxy, gx, gy, radius, turn, galaxyShown);
        // The sun: a churning disc up close, a single bright star from afar. It stays until the
        // trail's dot has faded in on top of it.
        if (t < END) {
          const r = SUN.radius * zoom;
          const fade = clamp(1 - (t - ZOOM) / (END - ZOOM));
          if (r > 2.5) drawSun(g, sunX, sunY, r, secs, t / IGNITE);
          else sparkle(g, Math.round(sunX), Math.round(sunY), 2 + Math.round(clamp(r - 0.9) * 2), fade);
        }
        gal.putImageData(layers.gal.image!, 0, 0);
      } else if (window.scrollY < g.h * PX) {
        // At rest it only turns a hair per frame: it's redrawn only once it has turned a little
        // further, and not at all once it's scrolled out of sight.
        const step = Math.round(turn / TURN_STEP);
        if (galaxyDirty || step !== spriteStep || radius !== spriteRadius) {
          g.buf.fill(0);
          blitGalaxy(g, turn, radius, gx, gy);
          gal.putImageData(layers.gal.image!, 0, 0);
          galaxyDirty = false;
        }
      }
    };

    // The resting galaxy is drawn once into a sprite, redrawn each time it has turned a step.
    const blitGalaxy = (f: Frame, turn: number, radius: number, gx: number, gy: number) => {
      const step = Math.round(turn / TURN_STEP);
      if (!sprite || step !== spriteStep || radius !== spriteRadius) {
        sprite = galaxySprite(galaxy, radius, step * TURN_STEP);
        spriteStep = step;
        spriteRadius = radius;
      }
      blit(f, sprite, Math.round(gx) - sprite.cx, Math.round(gy) - sprite.cy);
    };

    const loop = (time: number) => {
      draw(time);
      raf = requestAnimationFrame(loop);
    };
    const onResize = () => {
      build();
      draw(performance.now());
    };

    const pageObserver = new ResizeObserver(placePlanet);
    pageObserver.observe(document.body);

    build();
    raf = requestAnimationFrame(loop);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      pageObserver.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--background)]">
        <canvas ref={skyRef} className="pixelated absolute left-0 top-0" />
      </div>
      {/* Scrolls with the page: the galaxy at its top, the planet at its bottom. */}
      <div ref={pageRef} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 overflow-hidden">
        <canvas ref={galaxyRef} className="pixelated absolute left-0 top-0" />
        <canvas ref={planetRef} className="pixelated absolute left-0" />
      </div>
    </>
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
// How far the galaxy is turned between redraws of its resting sprite (radians): well under a pixel
// at its rim, so the turning still looks smooth.
const TURN_STEP = 0.008;

type Sprite = Frame & { cx: number; cy: number };

function galaxyReach(radius: number) {
  const reach = radius * 1.15;
  return {
    hw: reach * Math.sqrt(Math.cos(TILT) ** 2 + FLAT * FLAT * Math.sin(TILT) ** 2),
    hh: reach * Math.sqrt(Math.sin(TILT) ** 2 + FLAT * FLAT * Math.cos(TILT) ** 2),
  };
}

function galaxySprite(tex: Float32Array, radius: number, turn: number): Sprite {
  const { hw, hh } = galaxyReach(radius);
  const cx = Math.ceil(hw) + 1;
  const cy = Math.ceil(hh) + 1;
  const w = cx * 2 + 1;
  const h = cy * 2 + 1;
  const sprite: Sprite = { buf: new Uint32Array(w * h), w, h, cx, cy };
  drawGalaxy(sprite, tex, cx, cy, radius, turn, 1);
  return sprite;
}

// Copy a sprite's coloured pixels onto the frame, its top-left corner at (left, top).
function blit(f: Frame, s: Frame, left: number, top: number) {
  const ya = Math.max(0, -top);
  const yb = Math.min(s.h, f.h - top);
  const xa = Math.max(0, -left);
  const xb = Math.min(s.w, f.w - left);
  for (let y = ya; y < yb; y++) {
    const from = y * s.w;
    const to = (y + top) * f.w + left;
    for (let x = xa; x < xb; x++) {
      const c = s.buf[from + x];
      if (c) f.buf[to + x] = c;
    }
  }
}

function drawGalaxy(f: Frame, tex: Float32Array, cx: number, cy: number, radius: number, turn: number, shown = 1) {
  const cosT = Math.cos(TILT);
  const sinT = Math.sin(TILT);
  const cosR = Math.cos(turn);
  const sinR = Math.sin(turn);
  const { hw, hh } = galaxyReach(radius);
  const x0 = Math.max(0, Math.floor(cx - hw));
  const x1 = Math.min(f.w - 1, Math.ceil(cx + hw));
  const y0 = Math.max(0, Math.floor(cy - hh));
  const y1 = Math.min(f.h - 1, Math.ceil(cy + hh));
  const scale = TEX / (2 * EXTENT);
  // Everything below is linear along a row, so each pixel just adds a step instead of redoing the
  // math: a, b = position in the galaxy's own plane (units of its radius); u, v = texture position.
  const da = cosT / radius;
  const db = -sinT / FLAT / radius;
  const du = (da * cosR + db * sinR) * scale;
  const dv = (-da * sinR + db * cosR) * scale;
  const R2 = 1.3225;
  const A = da * da + db * db;
  // Smoothing between texels only matters up close, when one texel covers several pixels.
  const smoothLookup = radius > scale;
  const out = f.buf;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    // a, b at dx = 0 on this row, and the stretch of the row that lies inside the galaxy's disc.
    const a0 = (dy * sinT) / radius;
    const b0 = (dy * cosT) / FLAT / radius;
    const B = 2 * (a0 * da + b0 * db);
    const C = a0 * a0 + b0 * b0 - R2;
    const disc = B * B - 4 * A * C;
    if (disc < 0) continue;
    const root = Math.sqrt(disc);
    const xa = Math.max(x0, Math.ceil(cx + (-B - root) / (2 * A)));
    const xb = Math.min(x1, Math.floor(cx + (-B + root) / (2 * A)));
    if (xa > xb) continue;
    let dx = xa - cx;
    let a = a0 + da * dx;
    let b = b0 + db * dx;
    let u = (a * cosR + b * sinR + EXTENT) * scale - 0.5;
    let v = (-a * sinR + b * cosR + EXTENT) * scale - 0.5;
    const row = y * f.w;
    const by = (y & 3) * 4;
    for (let x = xa; x <= xb; x++, dx++, a += da, b += db, u += du, v += dv) {
      const d = BAYER_ROW[by + (x & 3)];
      if (d > shown) continue;
      const ix = Math.floor(u);
      const iy = Math.floor(v);
      if (ix < 0 || iy < 0 || ix >= TEX - 1 || iy >= TEX - 1) continue;
      const i = iy * TEX + ix;
      let density: number;
      if (smoothLookup) {
        const fx = u - ix;
        const fy = v - iy;
        const top = tex[i] + (tex[i + 1] - tex[i]) * fx;
        const bottom = tex[i + TEX] + (tex[i + TEX + 1] - tex[i + TEX]) * fx;
        density = top + (bottom - top) * fy;
      } else {
        density = tex[i];
      }
      const level = density + (d - 0.5) * 0.16;
      if (level <= LEVELS[0]) continue;
      let n = 1;
      while (n < LEVELS.length && level > LEVELS[n]) n++;
      const inner = 0.3 + (d - 0.5) * 0.14;
      out[row + x] = (a * a + b * b < inner * inner ? INNER : OUTER)[n];
    }
  }
}

// Where a point of the galaxy (face-on, in units of its radius) appears on screen, relative to the
// galaxy's center, once it's turned, squashed and tilted: the reverse of drawGalaxy's mapping.
function galaxyPoint(u: number, v: number, turn: number, radius: number) {
  const a = u * Math.cos(turn) - v * Math.sin(turn);
  const b = (u * Math.sin(turn) + v * Math.cos(turn)) * FLAT;
  return {
    x: (a * Math.cos(TILT) - b * Math.sin(TILT)) * radius,
    y: (a * Math.sin(TILT) + b * Math.cos(TILT)) * radius,
  };
}

// The star close up, in the trail dot's colors: a glowing disc, brightest in the middle, its
// surface churning, with a flickering corona of rays fading into the galaxy's purples.
// `life` runs from 0 (dark and dormant) to 1 (fully alight): it flickers, then flares up.
function drawSun(f: Frame, cx: number, cy: number, r: number, secs: number, life: number) {
  const alive = clamp(life);
  const flicker = alive < 1 ? 0.18 * Math.sin(secs * 37) * Math.sin(secs * 11) * (1 - alive) : 0;
  const bright = 0.2 + 0.8 * easeInOutCubic(alive) + flicker;
  const glow = r + (r * 0.4 + 4) * (0.15 + 0.85 * easeInOutCubic(alive));
  const x0 = Math.max(0, Math.floor(cx - glow));
  const x1 = Math.min(f.w - 1, Math.ceil(cx + glow));
  const y0 = Math.max(0, Math.floor(cy - glow));
  const y1 = Math.min(f.h - 1, Math.ceil(cy + glow));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const b = bayer(x, y);
      let color = 0;
      if (dist <= r) {
        const d = dist / r;
        const limb = Math.sqrt(1 - d * d);
        const ux = dx / r;
        const uy = dy / r;
        const churn =
          0.07 * Math.sin(ux * 26 + secs * 1.3) * Math.sin(uy * 22 - secs) +
          0.05 * Math.sin((ux + uy) * 17 + secs * 0.7);
        const v = (limb * 0.85 + 0.12 + churn) * bright + (b - 0.5) * 0.12;
        color = v > 0.9 ? P.white : v > 0.7 ? P.ice : v > 0.5 ? P.blue3 : v > 0.32 ? P.blue2 : v > 0.15 ? P.blue1 : P.purple1;
      } else if (dist < glow) {
        const q = (dist - r) / (glow - r);
        const angle = Math.atan2(dy, dx);
        const rays = 0.75 + 0.25 * Math.sin(angle * 7 + secs * 1.5) + 0.15 * Math.sin(angle * 13 - secs * 2.3);
        const c = (1 - q) * (1 - q) * rays * bright;
        if (b < c * 1.1) color = c > 0.55 ? P.ice : c > 0.35 ? P.blue2 : c > 0.18 ? P.purple2 : P.purple1;
      }
      if (color) f.buf[y * f.w + x] = color;
    }
  }
}

// A big planet at the very bottom of the page, lit from above, with a bright rim and a glowing atmosphere.
// Drawn as it sits at the very bottom of the page: only its glowing top shows.
function drawPlanet(f: Frame, width: number, height: number) {
  f.buf.fill(0);
  const R = Math.max(width * 0.75, 420);
  const cyCss = height + R * 0.8;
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
function drawNebula(f: Frame, nebula: Float32Array, nw: number, ox: number, oy: number, breathe: number) {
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
function clamp(x: number) {
  return Math.min(1, Math.max(0, x));
}
function easeInOutCubic(x: number) {
  const k = Math.min(1, Math.max(0, x));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}
