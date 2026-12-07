"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";

// A full-height section that fades in as it arrives and fades out as you scroll past it.
export function Section({
  id,
  children,
  className = "",
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  // 0 = section top touches the bottom of the screen, 1 = section bottom leaves the top.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0.08, 0.3, 0.68, 0.92], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0.08, 0.3, 0.68, 0.92], [60, 0, 0, -60]);
  const blur = useTransform(scrollYProgress, [0.68, 0.92], ["blur(0px)", "blur(6px)"]);

  return (
    <section
      id={id}
      ref={ref}
      className={`relative z-10 flex min-h-screen scroll-mt-0 flex-col justify-center px-6 py-32 sm:px-12 ${className}`}
    >
      <motion.div
        style={reduce ? undefined : { opacity, y, filter: blur }}
        className="mx-auto w-full max-w-4xl"
      >
        {children}
      </motion.div>
    </section>
  );
}
