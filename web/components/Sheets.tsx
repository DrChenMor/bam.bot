"use client";

import { Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/* ── "+" info sheets: Apple's tile-detail pattern, deadpan copy ─────── */

const SHEETS: Record<string, { title: string; body: ReactNode }> = {
  "bamba-100": {
    title: "The family bag. Engineered for sharing. In theory.",
    body: (
      <>
        <p>100 grams of puffed corn and peanut butter, sealed in a bag designed to be opened by a toddler with surgical precision.</p>
        <p>Most bags are finished before the car leaves the Coles car park. This is expected behaviour and is not covered by warranty.</p>
      </>
    ),
  },
  "bamba-25": {
    title: "Small bag. Big responsibility.",
    body: (
      <>
        <p>The 25g is the lunchbox format. It fits in a pencil case, a glovebox, and the pocket of a parent who said they weren&apos;t hungry.</p>
        <p>Coles lists it as &ldquo;KB&rdquo;. Nobody knows why. We have stopped asking.</p>
      </>
    ),
  },
  grill: {
    title: "Bissli Grill. The reasonable choice.",
    body: (
      <>
        <p>We compared every Bissli flavour against Grill. Grill won. We then compared Grill against Grill. It was a draw, which we consider a second win.</p>
        <p>Coles sells it as &ldquo;BBQ Flavour&rdquo;. Technically accurate. Spiritually incorrect.</p>
      </>
    ),
  },
  stores: {
    title: "How we know.",
    body: (
      <>
        <p>Every two hours, from 7am to 9pm, BamBot looks at what Coles shows online for a few of these nine stores, taking turns so each one gets checked several times a day.</p>
        <p>Online stock and shelf stock usually agree. When they don&apos;t, the shelf wins. The shelf always wins.</p>
      </>
    ),
  },
  holon: {
    title: "Holon, 1964.",
    body: (
      <>
        <p>Osem first made Bamba in Holon in 1964. Sixty-odd years, zero preservatives, and an unknown number of couch cushions lost to the crumbs.</p>
        <p>The Bamba Baby has been on the bag since 1992. He has not aged. We have questions.</p>
      </>
    ),
  },
};

export function InfoSheetButton({ sheet, className = "" }: { sheet: keyof typeof SHEETS | string; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const content = SHEETS[sheet];
  if (!content) return null;

  return (
    <>
      <button
        type="button"
        aria-label={`More about ${content.title}`}
        onClick={() => ref.current?.showModal()}
        className={`absolute z-10 grid place-items-center rounded-full transition-transform hover:scale-105 active:scale-95 ${className || "top-5 right-5 h-9 w-9 bg-ink/80 text-bg"}`}
      >
        <Plus weight="bold" className="h-4 w-4" />
      </button>
      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="sheet m-auto w-[min(92vw,820px)] rounded-[28px] bg-bg p-0 text-ink"
      >
        <div className="relative px-8 pt-16 pb-12 md:px-16 md:pt-20 md:pb-16">
          <button
            type="button"
            autoFocus
            aria-label="Close"
            onClick={() => ref.current?.close()}
            className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-ink transition-colors hover:bg-line"
          >
            <X weight="bold" className="h-4 w-4" />
          </button>
          <h3 className="max-w-xl text-4xl leading-[1.08] font-semibold tracking-[-0.03em] md:text-5xl">{content.title}</h3>
          <div className="mt-6 grid max-w-2xl gap-4 text-lg leading-relaxed font-medium text-ink/85">{content.body}</div>
        </div>
      </dialog>
    </>
  );
}

/* ── One surprise per visit, chosen at random ───────────────────────── */

const POPUPS: { title: string; body: string; cta?: { label: string; href: string }; lang?: "he" }[] = [
  { title: "Still scrolling?", body: "Bamba doesn't buy itself. Well. Not yet. We're working on it.", cta: { label: "See stock", href: "#stores" } },
  { title: "Breaking news.", body: "Scientists confirm Bissli Grill is still the best Bissli. The study had one participant. It was us.", cta: { label: "Grill alerts", href: "#bissli" } },
  { title: "Friendly reminder.", body: "Bamba is 50% peanuts. You are currently 0% Bamba. Let's fix that." },
  { title: "A note from legal.", body: "BamBot is not responsible for bags opened in the car. Or the trolley. Or the checkout line." },
  { title: "Tip.", body: "Choosing 'Every check' alerts is not a cry for help. Probably.", cta: { label: "Choose alerts", href: "#alerts" } },
  { title: "?מישהו פה גמר את כל הבמבה", body: "Someone finished all the Bamba. We're not naming names. (It was you.)", lang: "he" },
];

export function RandomPopup() {
  const reduce = useReducedMotion();
  const [popup, setPopup] = useState<(typeof POPUPS)[number] | null>(null);

  useEffect(() => {
    if (sessionStorage.getItem("bambot-popup")) return;
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      sessionStorage.setItem("bambot-popup", "1");
      setPopup(POPUPS[Math.floor(Math.random() * POPUPS.length)]);
    };
    // After a while on the page, or once they reach the Bissli shelf. Whichever is first. Once.
    const timer = window.setTimeout(show, 35000);
    const target = document.getElementById("bissli");
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && window.setTimeout(show, 1800), {
      threshold: 0.4,
    });
    if (target) io.observe(target);
    return () => {
      window.clearTimeout(timer);
      io.disconnect();
    };
  }, []);

  return (
    <AnimatePresence>
      {popup && (
        <motion.aside
          role="status"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="glass fixed right-4 bottom-4 left-4 z-50 rounded-[28px] border border-line p-6 shadow-[0_24px_60px_rgb(34_81_209_/_0.18)] sm:left-auto sm:w-[380px]"
        >
          <button
            type="button"
            aria-label="Close"
            onClick={() => setPopup(null)}
            className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-ink"
          >
            <X weight="bold" className="h-3.5 w-3.5" />
          </button>
          <p
            className={`pr-10 text-2xl font-semibold tracking-[-0.02em] ${popup.lang === "he" ? "font-[family-name:var(--font-hebrew)]" : ""}`}
            dir={popup.lang === "he" ? "rtl" : undefined}
            lang={popup.lang}
          >
            {popup.title}
          </p>
          <p className="mt-2 text-[17px] leading-snug text-muted">{popup.body}</p>
          {popup.cta && (
            <a
              href={popup.cta.href}
              onClick={() => setPopup(null)}
              className="mt-4 inline-block rounded-full bg-accent px-5 py-2 font-medium text-accent-ink active:scale-[0.98]"
            >
              {popup.cta.label}
            </a>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
