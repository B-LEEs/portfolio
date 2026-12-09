"use client";

import {
  motion,
  motionValue,
  type MotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { createContext, useContext, useRef, type ReactNode } from "react";
import { TRAIL_HEAD } from "./Squiggle";

// How far the trail has reached into the current section: 0 before it arrives, 1 once it's there.
const FULL = motionValue(1);
const Reach = createContext<MotionValue<number>>(FULL);

// A full-height section that fades in as it arrives and fades out as you scroll past it.
// When `stop` is set, the trail runs down a lane beside it. With `glow`, the section lights up softly
// once the trail reaches its top.
export function Section({
  id,
  children,
  stop = true,
  glow = false,
  align = "center",
  className = "",
  innerClassName = "",
}: {
  id: string;
  children: ReactNode;
  stop?: boolean;
  glow?: boolean;
  // Which side of the page the section sits on. The trail runs down the outer edge.
  align?: "left" | "right" | "center";
  className?: string;
  innerClassName?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  // 0 = section top touches the bottom of the screen, 1 = section bottom leaves the top.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0.08, 0.3, 0.7, 0.94], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0.08, 0.3, 0.7, 0.94], [60, 0, 0, -60]);

  // 0 until the trail's head reaches the top of the content, then up to 1.
  const { scrollYProgress: arrive } = useScroll({
    target: innerRef,
    offset: [
      [0, TRAIL_HEAD + 0.04],
      [0, TRAIL_HEAD - 0.08],
    ],
  });
  // Handed to the few things that use it (the label, the glow) rather than set as a CSS variable on
  // the section: a variable that changes every scrolled frame makes the browser restyle everything
  // inside, which is what made scrolling stutter on phones.
  const reach = reduce ? FULL : arrive;
  const glowOpacity = useTransform(reach, (r) => r * 0.07);
  const style = reduce ? undefined : { opacity, y };

  return (
    <section
      id={id}
      ref={ref}
      className={`relative z-10 flex min-h-screen flex-col justify-center py-32 pl-16 pr-6 sm:px-24 ${className}`}
    >
      <div className="mx-auto w-full max-w-6xl">
        <motion.div
          ref={innerRef}
          {...(stop ? { "data-trail-stop": align } : {})}
          style={style}
          className={`relative w-full ${alignClass[align]} ${innerClassName}`}
        >
          {glow && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute -inset-x-10 -inset-y-14 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_top,var(--accent)_0%,transparent_70%)]"
              style={{ opacity: glowOpacity }}
            />
          )}
          <Reach.Provider value={reach}>{children}</Reach.Provider>
        </motion.div>
      </div>
    </section>
  );
}

const alignClass = {
  left: "max-w-md sm:mr-auto",
  right: "max-w-md sm:ml-auto",
  center: "mx-auto max-w-md",
};

// A section's small heading. It warms up from dim purple to pink as the trail reaches it.
export function SectionLabel({ children }: { children: ReactNode }) {
  const reach = useContext(Reach);
  const color = useTransform(
    reach,
    (r) => `color-mix(in srgb, var(--accent) ${Math.round(Math.min(1, Math.max(0, r)) * 100)}%, #4a4170)`,
  );
  return (
    <motion.p className="mb-4 font-mono text-[11px] uppercase tracking-[0.2em]" style={{ color }}>
      {children}
    </motion.p>
  );
}
