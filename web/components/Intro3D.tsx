"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ProductShot } from "./ProductShot";

// three.js only loads in the browser, after the text is already on screen.
const PuffScene = dynamic(() => import("./three/PuffScene"), { ssr: false });

let webgl: boolean | null = null;
function hasWebGL() {
  if (webgl === null) {
    try {
      const c = document.createElement("canvas");
      webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
const noSubscribe = () => () => {};
// What this device can do: decided once in the browser, "pending" on the server.
const deviceSnapshot = () => (!hasWebGL() ? "static" : window.innerWidth < 768 ? "3d-compact" : "3d");

export function Intro3D({
  image,
  inCount,
  storeCount,
  checkedAt,
}: {
  image: string | null;
  inCount: number;
  storeCount: number;
  checkedAt: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const device = useSyncExternalStore(noSubscribe, deviceSnapshot, () => "pending");
  const mode = device === "pending" ? "pending" : reduce || device === "static" ? "static" : "3d";
  const compact = device === "3d-compact";
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(true);

  // Stop rendering frames once the intro is off screen.
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "100px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const textOpacity = useTransform(scrollYProgress, [0, 0.22], [1, 0]);
  const textY = useTransform(scrollYProgress, [0, 0.22], [0, -80]);
  const lineOpacity = useTransform(scrollYProgress, [0.42, 0.58, 0.86, 0.98], [0, 1, 1, 0]);
  const lineScale = useTransform(scrollYProgress, [0.42, 0.62], [0.92, 1]);
  const ease = [0.16, 1, 0.3, 1] as const;
  const enter = (delay: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 1, delay, ease } };

  return (
    <section ref={ref} className="relative motion-safe:h-[380vh]">
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        {/* soft stage light behind the scene */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_62%,var(--accent-soft),transparent_70%)]"
        />

        {mode === "3d" && (
          <motion.div
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            transition={{ duration: 1.2, ease }}
          >
            <PuffScene progress={scrollYProgress} puffs={compact ? 54 : 105} compact={compact} active={active} onReady={() => setReady(true)} />
          </motion.div>
        )}

        {mode === "static" && (
          <div className="blend-wrap absolute inset-x-0 bottom-[6dvh] mx-auto w-[min(70vw,380px)]">
            <ProductShot src={image} alt="A bag of Osem Bamba, 100g" eager className="aspect-square w-full" />
          </div>
        )}

        <motion.div
          style={reduce ? undefined : { opacity: textOpacity, y: textY }}
          className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-5 pt-14 text-center md:pt-16"
        >
          <motion.a
            href="#stores"
            {...enter(0)}
            className="glass inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm text-muted transition-colors hover:text-ink"
          >
            <span className="relative flex h-2 w-2">
              {inCount > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${inCount > 0 ? "bg-ok" : "bg-warn"}`} />
            </span>
            {inCount > 0 ? `Bamba 100g is in stock at ${inCount} of ${storeCount} stores` : `Bamba 100g is sold out at all ${storeCount} stores`}
            {checkedAt && <span className="hidden sm:inline">, as of {checkedAt}</span>}
          </motion.a>

          <motion.h1 {...enter(0.08)} className="mt-6 text-6xl leading-[0.95] font-semibold tracking-[-0.045em] sm:text-7xl md:text-8xl">
            Bamba. Located.
          </motion.h1>

          <motion.p {...enter(0.16)} className="mt-5 max-w-xl text-lg leading-relaxed text-muted md:text-[21px]">
            Nine Perth Coles stores, checked all day. So you never drive to Dianella for nothing.
          </motion.p>

          <motion.div {...enter(0.24)} className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a href="#alerts" className="rounded-full bg-accent px-6 py-3 text-[17px] font-medium text-accent-ink transition-transform active:scale-[0.98]">
              Get alerts
            </a>
            <a href="#bamba" className="rounded-full px-6 py-3 text-[17px] font-medium text-accent transition-colors hover:bg-accent-soft">
              See stock
            </a>
          </motion.div>
        </motion.div>

        {!reduce && (
          <motion.p
            aria-hidden
            style={{ opacity: lineOpacity, scale: lineScale }}
            className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 px-5 text-center text-5xl leading-[1.02] font-semibold tracking-[-0.045em] md:text-8xl"
          >
            Every puff.
            <br />
            Every store.
            <br />
            <span className="text-accent">All day long.</span>
          </motion.p>
        )}
      </div>
    </section>
  );
}
