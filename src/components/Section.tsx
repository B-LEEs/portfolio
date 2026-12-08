"use client";

import { motion, type MotionStyle, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { TRAIL_HEAD } from "./Squiggle";

// A full-height section that fades in as it arrives and fades out as you scroll past it.
// When `stop` is set, the trail runs down a lane beside it. With `glow`, the section lights up softly once the trail
// reaches its top (exposed to children as the CSS variable --reach, from 0 to 1).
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
  const blur = useTransform(scrollYProgress, [0.7, 0.94], ["blur(0px)", "blur(6px)"]);

  // 0 until the trail's head reaches the top of the content, then up to 1.
  const { scrollYProgress: arrive } = useScroll({
    target: innerRef,
    offset: [
      [0, TRAIL_HEAD + 0.04],
      [0, TRAIL_HEAD - 0.08],
    ],
  });
  const reach = useTransform(arrive, [0, 1], [0, 1]);

  const style = reduce
    ? ({ "--reach": 1 } as CSSProperties as MotionStyle)
    : ({ opacity, y, filter: blur, "--reach": reach } as MotionStyle);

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
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-10 -inset-y-14 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_at_top,var(--accent)_0%,transparent_70%)]"
              style={{ opacity: "calc(var(--reach) * 0.07)" }}
            />
          )}
          {children}
        </motion.div>
      </div>
    </section>
  );
}

const alignClass = {
  left: "max-w-xl sm:mr-auto",
  right: "max-w-xl sm:ml-auto",
  center: "mx-auto max-w-2xl",
};
