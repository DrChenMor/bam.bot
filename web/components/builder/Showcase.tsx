"use client";

import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const ShowcaseScene = dynamic(() => import("./ShowcaseScene"), { ssr: false });

/**
 * The 3D stage on the homepage. It only loads when it's about to scroll into view, and
 * stops drawing when it's off screen, so it costs nothing for people who never get here.
 */
export function Showcase() {
  const box = useRef<HTMLAnchorElement>(null);
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (e.isIntersecting) setNear(true);
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Link
      ref={box}
      href="/build"
      aria-label="Open the Snack Builder"
      className="relative block aspect-square w-full overflow-hidden rounded-[32px] bg-[radial-gradient(60%_55%_at_50%_45%,rgb(255_196_92/0.22),transparent_70%)] ring-1 ring-line transition-transform duration-500 hover:scale-[1.01]"
    >
      {near && <ShowcaseScene active={visible} still={reduce} />}
      <span className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-bg/70 px-3 py-1 text-[13px] text-muted backdrop-blur">
        Tap to build your own
      </span>
    </Link>
  );
}
