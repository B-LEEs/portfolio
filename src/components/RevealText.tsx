"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef } from "react";

// A paragraph whose words go from dim grey to full white, one by one, as it scrolls up the screen.
export function RevealText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(/\s+/).filter(Boolean);

  if (reduce) {
    return <p className={className}>{text}</p>;
  }

  return (
    <p ref={ref} className={className}>
      {words.map((word, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
          {word}
        </Word>
      ))}
    </p>
  );
}

// Several paragraphs that share one reveal: words light up in reading order, so the second paragraph
// only starts once the first one is fully lit.
export function RevealParagraphs({
  paragraphs,
  className = "",
  paragraphClassName = "",
}: {
  paragraphs: string[];
  className?: string;
  paragraphClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const split = paragraphs.map((p) => p.split(/\s+/).filter(Boolean));
  const starts = split.map((_, p) => split.slice(0, p).reduce((n, w) => n + w.length, 0));
  const total = split.reduce((n, w) => n + w.length, 0);

  if (reduce) {
    return (
      <div className={className}>
        {paragraphs.map((p, i) => (
          <p key={i} className={paragraphClassName}>
            {p}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div ref={ref} className={className}>
      {split.map((words, p) => (
        <p key={p} className={paragraphClassName}>
          {words.map((word, i) => (
            <Word
              key={i}
              progress={scrollYProgress}
              range={[(starts[p] + i) / total, (starts[p] + i + 1) / total]}
            >
              {word}
            </Word>
          ))}
        </p>
      ))}
    </div>
  );
}

function Word({
  children,
  progress,
  range,
}: {
  children: string;
  progress: MotionValue<number>;
  range: [number, number];
}) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return (
    <>
      <motion.span style={{ opacity }}>{children}</motion.span>{" "}
    </>
  );
}
