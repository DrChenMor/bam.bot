"use client";

import { CheckCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";

type Store = { key: string; name: string };

const FREQUENCIES = [
  { key: "weekly", title: "Weekly roundup", body: "Sunday afternoon. For the emotionally stable." },
  { key: "daily", title: "Daily roundup", body: "One email at 3pm. Just before school pickup." },
  { key: "restock", title: "Restocks only", body: "Good news only. An email when something you follow is back." },
  { key: "immediate", title: "Every change", body: "Restocks and sell-outs, as they happen." },
  { key: "every-check", title: "Every check", body: "Up to eight a day. We don't judge. We do worry." },
];

const WATCH_GROUPS = [
  {
    title: "Bamba",
    items: [
      { key: "bamba-100", label: "Bamba 100g" },
      { key: "bamba-25", label: "Bamba 25g" },
      { key: "bamba-flavours", label: "More Bamba" },
    ],
  },
  {
    title: "Bissli",
    items: [
      { key: "bissli", label: "All Bissli" },
      { key: "bissli-grill", label: "Bissli Grill (BBQ)" },
    ],
  },
  { title: "Everything else", items: [{ key: "osem-pantry", label: "The rest of the range" }] },
];

function Chip({ on, hint = false, onClick, children }: { on: boolean; hint?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-4 py-2 text-[15px] transition-colors active:scale-[0.98] ${
        on ? "border-accent bg-accent text-accent-ink" : "border-line bg-bg text-ink hover:border-muted"
      } ${hint ? "animate-pulse border-accent ring-4 ring-accent/25" : ""}`}
    >
      {children}
    </button>
  );
}

export function Signup({ stores }: { stores: Store[] }) {
  const reduce = useReducedMotion();
  const [frequency, setFrequency] = useState("restock");
  const [watches, setWatches] = useState<string[]>(["bamba-100", "bamba-25"]);
  const [picked, setPicked] = useState<string[]>(stores.map((s) => s.key));
  const [facts, setFacts] = useState(false);
  // First time someone picks a Bissli that isn't Grill, we gently question their judgement.
  const [wrongBissli, setWrongBissli] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  // "Watch for it" buttons elsewhere on the page pre-select a watch here.
  useEffect(() => {
    const on = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      setWatches((w) => (w.includes(key) ? w : [...w, key]));
    };
    window.addEventListener("bambot:watch", on);
    return () => window.removeEventListener("bambot:watch", on);
  }, []);

  const pickWatch = (key: string) => {
    if (key === "bissli" && !watches.includes("bissli") && !localStorage.getItem("bambot-wrong-bissli")) {
      localStorage.setItem("bambot-wrong-bissli", "1");
      setWrongBissli(true);
      window.setTimeout(() => setWrongBissli(false), 5000);
      return;
    }
    if (key === "bissli-grill") setWrongBissli(false);
    toggle(watches, setWatches, key);
  };

  const toggle = (list: string[], set: (v: string[]) => void, key: string) =>
    set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!watches.length) return (setState("error"), setMessage("Pick at least one thing to follow."));
    if (!picked.length) return (setState("error"), setMessage("Pick at least one store."));
    setState("sending");
    setMessage("");
    const company = (new FormData(e.currentTarget).get("company") as string) || "";
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, frequency, watches, stores: picked, facts, company }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      setState("done");
      setMessage(json.status === "updated" ? "Your settings are updated." : "You're in. Check your inbox.");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  return (
    <section id="alerts" className="px-5 py-24 md:py-32">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Choose your level of obsession.</h2>
        <p className="mt-4 max-w-2xl text-lg text-muted md:text-xl">
          Pick how often, what you follow and where. Only that, nothing more. Change it any time by signing up again with the same email.
        </p>

        <AnimatePresence mode="wait">
          {state === "done" ? (
            <motion.div
              key="done"
              initial={reduce ? false : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-12 flex flex-col items-center rounded-[28px] bg-surface px-6 py-20 text-center"
            >
              <CheckCircle weight="fill" className="h-14 w-14 text-ok" />
              <p className="mt-5 text-4xl font-semibold tracking-[-0.03em]">{message}</p>
              <p className="mt-3 text-muted">Keep it nutty.</p>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={submit} className="mt-12 grid gap-10 rounded-[28px] bg-surface p-6 md:p-10" noValidate>
              <fieldset>
                <legend className="text-xl font-semibold">How often?</legend>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {FREQUENCIES.map((f) => {
                    const on = frequency === f.key;
                    return (
                      <label
                        key={f.key}
                        className={`cursor-pointer rounded-[20px] border-2 bg-bg p-4 transition-colors ${
                          on ? "border-accent" : "border-transparent hover:border-line"
                        }`}
                      >
                        <input type="radio" name="frequency" value={f.key} checked={on} onChange={() => setFrequency(f.key)} className="sr-only" />
                        <span className="block font-semibold">{f.title}</span>
                        <span className="mt-1 block text-sm leading-snug text-muted">{f.body}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-xl font-semibold">What do you follow?</legend>
                <div className="mt-4 grid gap-5 md:grid-cols-3">
                  {WATCH_GROUPS.map((g) => (
                    <div key={g.title}>
                      <p className="mb-2 text-sm text-muted">{g.title}</p>
                      {g.title === "Bissli" && (
                        <AnimatePresence>
                          {wrongBissli && (
                            <motion.p
                              role="status"
                              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
                              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, x: [0, -6, 6, -4, 4, 0] }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.45 }}
                              className="mb-3 rounded-[14px] bg-ink px-4 py-3 text-[15px] leading-snug text-bg"
                            >
                              Seems like you chose the wrong Bissli. Try again.
                            </motion.p>
                          )}
                        </AnimatePresence>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {g.items.map((it) => (
                          <Chip
                            key={it.key}
                            on={watches.includes(it.key)}
                            hint={wrongBissli && it.key === "bissli-grill"}
                            onClick={() => pickWatch(it.key)}
                          >
                            {it.label}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <div className="flex items-baseline justify-between gap-4">
                  <legend className="text-xl font-semibold">Which stores?</legend>
                  <button
                    type="button"
                    className="text-[15px] text-accent"
                    onClick={() => setPicked(picked.length === stores.length ? [] : stores.map((s) => s.key))}
                  >
                    {picked.length === stores.length ? "Clear all" : "Select all"}
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {stores.map((s) => (
                    <Chip key={s.key} on={picked.includes(s.key)} onClick={() => toggle(picked, setPicked, s.key)}>
                      {s.name}
                    </Chip>
                  ))}
                </div>
              </fieldset>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[20px] bg-bg p-4">
                <span>
                  <span className="block font-semibold">Add a Bamba fact</span>
                  <span className="text-sm text-muted">Something to read while you wait.</span>
                </span>
                <input type="checkbox" checked={facts} onChange={(e) => setFacts(e.target.checked)} className="peer sr-only" />
                <span className="relative h-8 w-[52px] shrink-0 rounded-full bg-surface-2 transition-colors peer-checked:bg-ok after:absolute after:top-1 after:left-1 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-accent" />
              </label>

              <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
                <div className="grid gap-2">
                  <label htmlFor="email" className="font-semibold">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-14 rounded-[14px] border border-line bg-bg px-4 text-[17px] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </div>
                {/* honeypot */}
                <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="h-14 rounded-full bg-accent px-8 text-[17px] font-medium whitespace-nowrap text-accent-ink transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {state === "sending" ? "Signing you up..." : "Get alerts"}
                </button>
              </div>
              {state === "error" && (
                <p role="alert" className="-mt-6 text-[15px] text-warn">
                  {message}
                </p>
              )}
              <p className="-mt-4 text-sm text-muted">
                We only use your email for BamBot. Every email has a one-click unsubscribe.
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
