"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

const TEXT =
  "In 1964, Osem made a peanut puff in Holon. Sixty years later, we built the most advanced system in Western Australia for finding it. For a snack. Yes, really.";

function Word({ word, progress, range }: { word: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return <motion.span style={{ opacity }}>{word} </motion.span>;
}

/** Apple's "text lights up as you scroll" moment: one sentence, pinned while it fills in. */
export function Statement() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const words = TEXT.split(" ");

  return (
    <section ref={ref} className={reduce ? "" : "relative h-[220vh]"}>
      <div className={`${reduce ? "py-32" : "sticky top-0 min-h-[100dvh]"} flex items-center px-5`}>
        <p className="mx-auto max-w-4xl text-4xl font-semibold leading-[1.12] tracking-[-0.03em] md:text-6xl">
          {reduce
            ? TEXT
            : words.map((w, i) => (
                <Word key={i} word={w} progress={scrollYProgress} range={[(i / words.length) * 0.8, ((i + 1) / words.length) * 0.8]} />
              ))}
        </p>
      </div>
    </section>
  );
}
