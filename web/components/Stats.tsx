"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { SiteStats, StatsWatch, WatchStats } from "@/lib/data";

const WATCHES: { key: StatsWatch; label: string }[] = [
  { key: "bamba-100", label: "Bamba 100g" },
  { key: "bamba-25", label: "Bamba 25g" },
  { key: "bissli-grill", label: "Bissli Grill" },
];

const nf = new Intl.NumberFormat("en-AU");
const date = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Perth" }).format(new Date(iso));

function duration(hours: number) {
  if (hours >= 48) return { value: nf.format(Math.round(hours / 24)), unit: "days" };
  return { value: nf.format(Math.round(hours)), unit: "hours" };
}

/* A hero figure with a plain-language caption. */
function Figure({ value, unit, caption }: { value: string; unit?: string; caption: string }) {
  return (
    <div className="rounded-[28px] bg-surface p-6 md:p-7">
      <p className="text-5xl font-semibold tracking-[-0.04em] tabular-nums md:text-6xl">
        {value}
        {unit && <span className="ml-1 text-2xl tracking-[-0.02em] text-muted md:text-3xl">{unit}</span>}
      </p>
      <p className="mt-3 text-[15px] leading-snug text-muted">{caption}</p>
    </div>
  );
}

/* Columns with the best one emphasised; hover any column for the exact numbers. */
function Columns({ title, data, note }: { title: string; data: WatchStats["hour"]; note: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.inPct ?? 0));
  const best = data.reduce((bi, d, i) => ((d.inPct ?? -1) > (data[bi].inPct ?? -1) ? i : bi), 0);
  const shown = hover ?? best;
  const d = data[shown];

  return (
    <div className="rounded-[28px] border border-line p-6 md:p-7">
      <div className="flex items-baseline justify-between gap-4">
        <h4 className="text-lg font-semibold">{title}</h4>
        <p className="text-right text-sm text-muted" aria-live="polite">
          {d.inPct === null ? (
            `${d.label}: not enough checks yet`
          ) : (
            <>
              <span className="font-semibold text-ink">{d.label}</span> in stock {d.inPct}% of {nf.format(d.seen)} checks
            </>
          )}
        </p>
      </div>
      <div className="mt-6 flex h-40 items-end gap-1.5" onMouseLeave={() => setHover(null)}>
        {data.map((c, i) => (
          <button
            type="button"
            key={c.label}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={c.inPct === null ? `${c.label}: not enough checks` : `${c.label}: in stock ${c.inPct}% of ${c.seen} checks`}
            className="group flex h-full flex-1 flex-col justify-end"
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${
                i === best ? "bg-accent" : i === hover ? "bg-muted/60" : "bg-muted/25"
              }`}
              style={{ height: c.inPct === null ? 2 : `${Math.max(2, (c.inPct / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        {data.map((c, i) => (
          <span key={c.label} className={`flex-1 text-center text-[11px] tabular-nums ${i === shown ? "font-semibold text-ink" : "text-muted"}`}>
            {data.length > 8 && i % 2 === 1 ? "" : c.label}
          </span>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{note}</p>
    </div>
  );
}

export function Stats({ stats }: { stats: SiteStats }) {
  const reduce = useReducedMotion();
  const [watch, setWatch] = useState<StatsWatch>("bamba-100");
  if (!stats) return null;
  const w = stats.watches[watch];
  const label = WATCHES.find((x) => x.key === watch)!.label;
  const ranked = w.stores.filter((s) => s.inPct !== null);
  const pending = w.stores.filter((s) => s.inPct === null);
  const top = ranked[0];
  const lead = Math.max(0.1, top?.inPct ?? 0); // bars are relative to the leader; exact % is printed beside each
  const bestDay = [...w.weekday].sort((a, b) => (b.inPct ?? -1) - (a.inPct ?? -1))[0];
  const bestHour = [...w.hour].sort((a, b) => (b.inPct ?? -1) - (a.inPct ?? -1))[0];
  const drought = w.longestOut ? duration(w.longestOut.hours) : null;
  const sellout = w.fastestSellout ? duration(w.fastestSellout.hours) : null;

  return (
    <section id="geeks" className="px-5 py-24 md:py-32">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">For the geeks.</h2>
        <p className="mt-4 max-w-2xl text-lg text-muted md:text-xl">
          {nf.format(stats.runs)} checks since {stats.since ? date(stats.since) : "the beginning"}. Every number here is real.
        </p>

        <div role="tablist" aria-label="Product" className="mt-10 inline-flex rounded-full bg-surface p-1">
          {WATCHES.map((x) => (
            <button
              key={x.key}
              role="tab"
              aria-selected={watch === x.key}
              onClick={() => setWatch(x.key)}
              className={`rounded-full px-4 py-2 text-[15px] font-medium transition-colors sm:px-5 ${
                watch === x.key ? "bg-bg text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={watch}
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            {w.totalSeen < 30 ? (
              <div className="mt-8 rounded-[28px] bg-surface px-6 py-16 text-center">
                <p className="text-3xl font-semibold tracking-[-0.03em]">Counting started.</p>
                <p className="mx-auto mt-3 max-w-md text-muted">
                  We only began tracking {label} with this version of BamBot. Give it a week and this fills with numbers.
                </p>
              </div>
            ) : (
              <>
                {w.since && (
                  <p className="mt-6 text-sm text-muted">
                    {label} counted since {date(w.since)}, from {nf.format(w.totalSeen)} checks where Coles actually sold it online.
                  </p>
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Figure value={`${w.inPct}%`} caption={`of all checks found ${label} in stock somewhere we looked.`} />
                  <Figure value={nf.format(w.restocks)} caption="times it came back after selling out." />
                  {drought && w.longestOut ? (
                    <Figure
                      value={drought.value}
                      unit={drought.unit}
                      caption={`Longest drought: ${w.longestOut.store}, ${date(w.longestOut.from)} to ${date(w.longestOut.to)}.`}
                    />
                  ) : (
                    <Figure value="0" unit="droughts" caption="It has never sold out. Suspicious." />
                  )}
                  {sellout && w.fastestSellout ? (
                    <Figure value={sellout.value} unit={sellout.unit} caption={`Fastest sell-out: ${w.fastestSellout.store}, ${date(w.fastestSellout.from)}.`} />
                  ) : (
                    <Figure value="?" caption="No sell-out caught yet." />
                  )}
                </div>

                <div className="mt-4 rounded-[28px] bg-surface p-6 md:p-8">
                  <h3 className="text-2xl font-semibold tracking-[-0.02em] md:text-3xl">Who gets the most.</h3>
                  <p className="mt-1 text-muted">
                    {top ? `${top.name} has ${label} in stock ${top.inPct}% of the time.` : "Not enough checks yet."} Share of checks with stock.
                  </p>
                  <ul className="mt-6 grid gap-4">
                    {ranked.map((s, i) => (
                      <li key={s.key} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-4 sm:grid-cols-[10rem_1fr_9rem]" title={`${s.restocks} restocks`}>
                        <span className={`truncate ${i === 0 ? "font-semibold" : ""}`}>{s.name}</span>
                        <span className="h-2">
                          <span
                            className={`block h-2 rounded-r-[4px] ${i === 0 ? "bg-accent" : "bg-muted/35"}`}
                            style={{ width: `${Math.max(2, ((s.inPct ?? 0) / lead) * 100)}%` }}
                          />
                        </span>
                        <span className="text-right tabular-nums">
                          <span className="font-semibold">{s.inPct}%</span>
                          <span className="hidden text-sm text-muted sm:inline"> of {nf.format(s.seen)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {pending.length > 0 && (
                    <p className="mt-6 text-sm text-muted">
                      Still collecting: {pending.map((s) => s.name).join(", ")}. Stores that don&apos;t list Osem online show up here once they do.
                    </p>
                  )}
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_3fr]">
                  <Columns
                    title="Best day"
                    data={w.weekday}
                    note={bestDay?.inPct !== null ? `${bestDay.label} is your best bet. Across all stores.` : "Not enough checks yet."}
                  />
                  <Columns
                    title="Best time"
                    data={w.hour}
                    note={bestHour?.inPct !== null ? `Around ${bestHour.label} is when it's most often there.` : "Not enough checks yet."}
                  />
                </div>

                <div className="mt-4 rounded-[28px] border border-line p-6 md:p-8">
                  <h3 className="text-2xl font-semibold tracking-[-0.02em]">Price history.</h3>
                  {w.prices.length === 0 ? (
                    <p className="mt-2 text-muted">No price seen yet.</p>
                  ) : w.prices.length === 1 ? (
                    <p className="mt-2 text-muted">
                      Steady at <span className="font-semibold text-ink">{w.prices[0].price}</span> since {date(w.prices[0].from)}. Inflation who?
                    </p>
                  ) : (
                    <ol className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-3">
                      {w.prices.map((p, i) => (
                        <li key={p.from} className="flex items-center gap-3">
                          {i > 0 && <span className="text-muted">to</span>}
                          <span className="rounded-full bg-surface px-4 py-2">
                            <span className="font-semibold tabular-nums">{p.price}</span>
                            <span className="ml-2 text-sm text-muted">{date(p.from)}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
