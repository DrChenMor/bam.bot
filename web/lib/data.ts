import "server-only";
import { cacheLife } from "next/cache";
import { readFile } from "node:fs/promises";
import path from "node:path";

/*
 * The bot (GitHub Actions) commits config.json, history.json and catalog.json
 * to the repo. The site reads them straight from GitHub, so there is no extra
 * database for stock data. In local dev it reads the files next to /web.
 */

export type GroupKey = "bamba-100" | "bamba-25" | "bamba-flavours" | "bissli" | "osem-pantry";
export const GROUP_ORDER: GroupKey[] = ["bamba-100", "bamba-25", "bamba-flavours", "bissli", "osem-pantry"];

type RawProduct = { name: string; price: string; available: boolean; group?: string };
type RawStore = { store: string; key?: string; timestamp: string; ok?: boolean; products: RawProduct[] };
type Config = {
  stores: { key: string; name: string; id: string; address: string; url: string }[];
  watch_groups: { key: GroupKey; label: string; hint: string }[];
  special_watches?: { key: string; label: string; hint: string }[];
  /** product name -> our own photo in /public (Coles sometimes shows the wrong one). */
  image_overrides?: Record<string, string>;
  /** product name -> reason to show no photo at all. */
  hide_images?: Record<string, string>;
};
type Catalog = Record<string, { image?: string | null; url?: string | null }>;

export type StoreView = {
  key: string;
  name: string;
  address: string;
  checkedAt: string | null; // ISO
};

export type ProductView = {
  name: string;
  short: string;
  size: string | null;
  price: string | null;
  group: GroupKey;
  image: string | null;
  url: string | null;
  /** store key -> in stock? (null = not checked / not listed there) */
  stock: Record<string, boolean | null>;
  inCount: number;
};

export type SiteData = {
  stores: StoreView[];
  groups: Config["watch_groups"];
  specials: NonNullable<Config["special_watches"]>;
  products: ProductView[];
  lastCheck: string | null;
  checksKept: number;
};

const FLAVOUR_WORDS = ["hazelnut", "filling", "nougat", "strawberry", "halva", "chocolate", "cream", "red"];

export function parseSize(name: string): string | null {
  const parts = name.split("|");
  const order = parts.length > 1 ? [...parts.slice(1), parts[0]] : parts;
  for (const chunk of order) {
    const m = chunk.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/i);
    if (m) return `${m[1]}${m[2].toLowerCase()}`;
  }
  return null;
}

/** Same rules as bambot_core.classify in Python. */
export function classify(name: string): GroupKey {
  const n = name.toLowerCase();
  const size = parseSize(name);
  if (n.includes("bamba")) {
    const plain = !FLAVOUR_WORDS.some((w) => n.includes(w));
    if (plain && size === "100g") return "bamba-100";
    if (plain && size === "25g") return "bamba-25";
    return "bamba-flavours";
  }
  if (n.includes("bissli")) return "bissli";
  return "osem-pantry";
}

/** "Bissli Grill" is what people call it; Coles sells it as "BBQ Flavour Bissli". */
export function isBissliGrill(name: string) {
  const n = name.toLowerCase();
  return n.includes("bissli") && (n.includes("grill") || n.includes("bbq") || n.includes("barbecue"));
}

function shortName(name: string, group: GroupKey) {
  if (group === "bamba-100") return "Bamba 100g";
  if (group === "bamba-25") return "Bamba 25g";
  return name.split("|")[0].trim().replace(/^osem\s+/i, "");
}

function directImage(src?: string | null) {
  if (!src) return null;
  if (src.includes("_next/image") && src.includes("url=")) {
    try {
      return new URL(src).searchParams.get("url");
    } catch {
      return src;
    }
  }
  return src;
}

const BASE =
  process.env.DATA_BASE_URL ??
  (process.env.NODE_ENV === "production" ? "https://raw.githubusercontent.com/DrChenMor/bam.bot/main/" : null);

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    if (BASE) {
      const res = await fetch(BASE + file);
      if (!res.ok) return fallback;
      return (await res.json()) as T;
    }
    // local development only (production reads from GitHub above)
    return JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "..", file), "utf8")) as T;
  } catch {
    return fallback;
  }
}

function storeOk(s: RawStore) {
  return s.ok ?? s.products.length > 0;
}

export async function getSiteData(): Promise<SiteData> {
  "use cache";
  cacheLife("minutes");

  const [config, history, catalog] = await Promise.all([
    readJson<Config>("config.json", { stores: [], watch_groups: [] }),
    readJson<{ runs: RawStore[][] }>("history.json", { runs: [] }),
    readJson<Catalog>("catalog.json", {}),
  ]);

  const keyFor = (s: RawStore) =>
    s.key ?? config.stores.find((c) => c.name.toLowerCase() === s.store.toLowerCase())?.key ?? s.store.toLowerCase();

  // Latest successful check for each store (stores can fail individually).
  const latest = new Map<string, RawStore>();
  for (const run of [...history.runs].reverse()) {
    for (const s of run) {
      const k = keyFor(s);
      if (!latest.has(k) && storeOk(s)) latest.set(k, s);
    }
  }

  const products = new Map<string, ProductView>();
  for (const store of config.stores) {
    const s = latest.get(store.key);
    if (!s) continue;
    for (const p of s.products) {
      // Older history searched "bamba" and sometimes recorded peanut butter. Keep Osem only.
      if (!p.name.toLowerCase().includes("osem")) continue;
      const group = (GROUP_ORDER.includes(p.group as GroupKey) ? p.group : classify(p.name)) as GroupKey;
      let view = products.get(p.name);
      if (!view) {
        view = {
          name: p.name,
          short: shortName(p.name, group),
          size: parseSize(p.name),
          price: p.price && p.price !== "n/a" ? p.price : null,
          group,
          image:
            config.image_overrides?.[p.name] ?? (config.hide_images?.[p.name] ? null : directImage(catalog[p.name]?.image)),
          url: catalog[p.name]?.url ?? null,
          stock: Object.fromEntries(config.stores.map((c) => [c.key, null])),
          inCount: 0,
        };
        products.set(p.name, view);
      }
      if (!view.price && p.price && p.price !== "n/a") view.price = p.price;
      view.stock[store.key] = p.available;
      if (p.available) view.inCount += 1;
    }
  }

  // A store that was checked but doesn't list a product: show "not there", not "not checked".
  for (const store of config.stores) {
    if (!latest.has(store.key)) continue;
    for (const view of products.values()) if (view.stock[store.key] === null) view.stock[store.key] = false;
  }

  const sorted = [...products.values()].sort(
    (a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || b.inCount - a.inCount || a.short.localeCompare(b.short),
  );

  const stamps = [...latest.values()].map((s) => s.timestamp).sort();
  return {
    stores: config.stores.map((s) => ({
      key: s.key,
      name: s.name,
      address: s.address,
      checkedAt: latest.get(s.key)?.timestamp ?? null,
    })),
    groups: config.watch_groups,
    specials: config.special_watches ?? [],
    products: sorted,
    lastCheck: stamps.at(-1) ?? null,
    checksKept: history.runs.length,
  };
}

export function perthTime(iso: string | null, withDay = false) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Perth",
    hour: "numeric",
    minute: "2-digit",
    ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}),
  })
    .format(d)
    .replace(" am", "am")
    .replace(" pm", "pm");
}

/* ── Long-term stats (stats.json, kept by the bot, backfilled from git history) ── */

type RawStreak = { hours: number; from: string; to: string } | null;
type RawStatsProduct = {
  group: string;
  first: string;
  seen: number;
  in: number;
  restocks: number;
  sellouts: number;
  longest_out: RawStreak;
  shortest_in: RawStreak;
};
type RawStats = {
  since: string | null;
  runs: number;
  stores: Record<string, { checks: number; first: string; products: Record<string, RawStatsProduct> }>;
  patterns: Record<string, { hour: [number, number][]; weekday: [number, number][] }>;
  prices: Record<string, { price: string; from: string }[]>;
};

export type StatsWatch = "bamba-100" | "bamba-25" | "bissli-grill";
export const STATS_WATCHES: { key: StatsWatch; label: string }[] = [
  { key: "bamba-100", label: "Bamba 100g" },
  { key: "bamba-25", label: "Bamba 25g" },
  { key: "bissli-grill", label: "Bissli Grill" },
];

export type WatchStats = {
  stores: { key: string; name: string; inPct: number | null; seen: number; restocks: number; since: string | null }[];
  weekday: { label: string; inPct: number | null; seen: number }[];
  hour: { label: string; inPct: number | null; seen: number }[];
  prices: { price: string; from: string }[];
  totalSeen: number;
  /** first real reading of this product (checks with no price shown don't count) */
  since: string | null;
  inPct: number | null;
  restocks: number;
  longestOut: { hours: number; from: string; to: string; store: string } | null;
  fastestSellout: { hours: number; from: string; to: string; store: string } | null;
};

export type SiteStats = { since: string | null; runs: number; watches: Record<StatsWatch, WatchStats> } | null;

const MIN_SAMPLE = 30; // fewer checks than this and a percentage would be noise

function matchesWatch(name: string, watch: StatsWatch) {
  if (watch === "bissli-grill") return isBissliGrill(name) && parseSize(name) === "70g";
  return classify(name) === watch;
}

const pct = (a: number, b: number) => (b >= MIN_SAMPLE ? Math.round((a / b) * 1000) / 10 : null);

export async function getStats(): Promise<SiteStats> {
  "use cache";
  cacheLife("minutes");
  const [config, raw] = await Promise.all([
    readJson<Config>("config.json", { stores: [], watch_groups: [] }),
    readJson<RawStats | null>("stats.json", null),
  ]);
  if (!raw || !raw.runs) return null;

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const watches = {} as Record<StatsWatch, WatchStats>;

  for (const { key: watch } of STATS_WATCHES) {
    let totalIn = 0;
    let totalSeen = 0;
    let restocks = 0;
    let longestOut: WatchStats["longestOut"] = null;
    let fastest: WatchStats["fastestSellout"] = null;
    let since: string | null = null;
    const prices = new Map<string, string>(); // from -> price, merged across matching names

    const stores = config.stores.map((s) => {
      const st = raw.stores[s.key];
      let sIn = 0;
      let sSeen = 0;
      let sRestocks = 0;
      for (const [name, p] of Object.entries(st?.products ?? {})) {
        if (!matchesWatch(name, watch)) continue;
        sIn += p.in;
        sSeen += p.seen;
        sRestocks += p.restocks;
        if (p.first && (!since || p.first < since)) since = p.first;
        if (p.longest_out && (!longestOut || p.longest_out.hours > longestOut.hours)) longestOut = { ...p.longest_out, store: s.name };
        if (p.shortest_in && (!fastest || p.shortest_in.hours < fastest.hours)) fastest = { ...p.shortest_in, store: s.name };
      }
      totalIn += sIn;
      totalSeen += sSeen;
      restocks += sRestocks;
      return { key: s.key, name: s.name, inPct: pct(sIn, sSeen), seen: sSeen, restocks: sRestocks, since: st?.first ?? null };
    });

    for (const [name, hist] of Object.entries(raw.prices)) {
      if (!matchesWatch(name, watch)) continue;
      for (const h of hist) if (!prices.has(h.from)) prices.set(h.from, h.price);
    }
    const priceList = [...prices.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([from, price]) => ({ from, price }))
      .filter((p, i, arr) => i === 0 || arr[i - 1].price !== p.price);

    const pat = raw.patterns[watch];
    watches[watch] = {
      stores: stores.sort((a, b) => (b.inPct ?? -1) - (a.inPct ?? -1)),
      weekday: days.map((label, i) => ({ label, inPct: pat ? pct(pat.weekday[i][0], pat.weekday[i][1]) : null, seen: pat?.weekday[i][1] ?? 0 })),
      hour: Array.from({ length: 15 }, (_, k) => {
        const h = k + 7; // 7am to 9pm, when the bot runs
        const cell = pat?.hour[h] ?? [0, 0];
        return { label: h === 12 ? "12pm" : h < 12 ? `${h}am` : `${h - 12}pm`, inPct: pct(cell[0], cell[1]), seen: cell[1] };
      }),
      prices: priceList,
      totalSeen,
      since,
      inPct: pct(totalIn, totalSeen),
      restocks,
      longestOut,
      fastestSellout: fastest,
    };
  }
  return { since: raw.since, runs: raw.runs, watches };
}
