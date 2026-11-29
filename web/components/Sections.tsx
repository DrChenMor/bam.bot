import { Check, Fire, Minus, X } from "@phosphor-icons/react/dist/ssr";
import type { ProductView, SiteData, StoreView } from "@/lib/data";
import { isBissliGrill } from "@/lib/data";
import { ProductShot } from "./ProductShot";
import { InfoSheetButton } from "./Sheets";
import { StorePopup } from "./StorePopup";
import { Reveal, WatchButton } from "./ui";

function storeRows(p: ProductView, stores: StoreView[]) {
  return stores.map((s) => ({ name: s.name, state: p.stock[s.key] ?? null }));
}

function StockLine({ p, total }: { p: ProductView; total: number }) {
  if (p.inCount === 0) return <span className="text-warn">Sold out at all {total} stores</span>;
  return (
    <span className="text-ok">
      In stock at {p.inCount} of {total}
    </span>
  );
}

function StoreChips({ p, stores }: { p: ProductView; stores: StoreView[] }) {
  return (
    <ul className="mt-6 flex flex-wrap justify-center gap-2">
      {stores.map((s) => {
        const v = p.stock[s.key];
        const style =
          v === true
            ? "bg-bg text-ink border-line"
            : v === false
              ? "border-transparent bg-transparent text-muted line-through decoration-muted/50"
              : "border-dashed border-line text-muted/70";
        return (
          <li key={s.key} className={`rounded-full border px-3 py-1 text-[13px] ${style}`} title={v === null ? "Not checked yet" : undefined}>
            {s.name}
          </li>
        );
      })}
    </ul>
  );
}

/* ── Bamba: two hero tiles, then the extended family ─────────────────── */
export function BambaSection({ data }: { data: SiteData }) {
  const total = data.stores.length;
  const big = (["bamba-100", "bamba-25"] as const).map((g) => data.products.find((p) => p.group === g));
  const more = data.products.filter((p) => p.group === "bamba-flavours");
  const lines = {
    "bamba-100": "The original. In its most generous size.",
    "bamba-25": "All of the puff. A quarter of the commitment.",
  };

  return (
    <section id="bamba" className="px-5 py-24 md:py-32">
      <div className="mx-auto max-w-6xl">
        <Reveal className="text-center">
          <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Two sizes. Tracked separately.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted md:text-xl">
            The family bag and the lunchbox one are not the same snack, so we never mix them up. Grey means sold out. Dashed means not checked yet.
          </p>
        </Reveal>

        <div className="mt-16 grid gap-5 md:grid-cols-2">
          {big.map((p, i) => {
            const key = i === 0 ? "bamba-100" : "bamba-25";
            return (
              <Reveal key={key} delay={i * 0.1}>
                <article
                  className={`relative flex h-full flex-col items-center rounded-[28px] px-6 pt-10 pb-8 text-center md:px-10 ${
                    i === 0 ? "bg-surface" : "bg-accent-soft"
                  }`}
                >
                  <InfoSheetButton sheet={key} />
                  <h3 className="text-4xl font-semibold tracking-[-0.03em] md:text-5xl">{i === 0 ? "Bamba 100g" : "Bamba 25g"}</h3>
                  <p className="mt-2 text-muted">{lines[key]}</p>
                  <ProductShot
                    src={p?.image ?? null}
                    alt={i === 0 ? "Bamba 100g bag" : "Bamba 25g bag"}
                    className={`my-8 aspect-square ${i === 0 ? "w-60 md:w-72" : "w-44 md:w-52"}`}
                  />
                  {p ? (
                    <>
                      <p className="text-2xl font-semibold">{p.price ?? "Price not shown"}</p>
                      <p className="mt-1 text-[17px] font-medium">
                        <StockLine p={p} total={total} />
                      </p>
                      <StoreChips p={p} stores={data.stores} />
                    </>
                  ) : (
                    <p className="text-muted">Not listed at any store right now.</p>
                  )}
                </article>
              </Reveal>
            );
          })}
        </div>

        {more.map((p) => (
          <Reveal key={p.name} className="mt-5">
            <article className="relative grid items-center gap-6 rounded-[28px] bg-surface p-6 md:grid-cols-[auto_1fr] md:gap-12 md:p-10">
              <ProductShot src={p.image} alt={p.short} className="mx-auto aspect-square w-40 md:w-48" />
              <div className="text-center md:text-left">
                <p className="text-sm font-medium text-muted">More Bamba</p>
                <h3 className="mt-1 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{p.short.replace(/^Bamba Snacks /, "Bamba ")}</h3>
                <p className="mt-2 text-muted">Same legend. Bold new ideas.{p.size ? ` ${p.size}` : ""}{p.price ? `, ${p.price}` : ""}.</p>
                <p className="mt-3 text-[17px] font-medium">
                  <StockLine p={p} total={total} />
                </p>
                <div className="md:[&>ul]:justify-start">
                  <StoreChips p={p} stores={data.stores} />
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ── Bissli: a swipeable shelf, led by the undisputed champion ──────── */
function GrillArt() {
  // Our own artwork: Coles' photo for the regular BBQ bag shows the wrong product.
  return (
    <div className="mx-auto grid aspect-square w-44 place-items-center rounded-[22%] bg-[radial-gradient(circle_at_30%_25%,#ffb347,#e8461b_60%,#9b1d0f)] text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.35)]">
      <div className="text-center">
        <Fire weight="fill" className="mx-auto h-16 w-16 drop-shadow" />
        <p className="mt-1 text-2xl font-bold tracking-[-0.02em]">Grill</p>
      </div>
    </div>
  );
}

function bissliName(p: ProductView) {
  const base = p.short.replace(/ Snacks$/, "").replace(/ Flavour/, "");
  return isBissliGrill(p.name) ? base.replace(/BBQ Bissli/, "Bissli Grill").replace(/BBQ$/, "Grill") : base;
}

export function BissliSection({ data }: { data: SiteData }) {
  const total = data.stores.length;
  const bissli = data.products.filter((p) => p.group === "bissli");
  // Grill first (the regular bag, then the family pack), then everything else.
  const shelf = [...bissli].sort(
    (a, b) =>
      Number(isBissliGrill(b.name)) - Number(isBissliGrill(a.name)) ||
      Number(b.size === "70g") - Number(a.size === "70g") ||
      b.inCount - a.inCount,
  );

  return (
    <section id="bissli" className="overflow-hidden py-24 md:py-32">
      <Reveal className="mx-auto max-w-6xl px-5">
        <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Bissli.</h2>
        <p className="mt-4 max-w-xl text-lg text-muted md:text-xl">Every flavour, every store. Grill first, obviously.</p>
      </Reveal>

      <div className="no-scrollbar mt-12 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pt-1 pb-4 md:scroll-px-[max(1.25rem,calc((100vw_-_72rem)/2_+_1.25rem))] md:px-[max(1.25rem,calc((100vw_-_72rem)/2_+_1.25rem))]">
        {shelf.length === 0 && (
          <article className="relative flex w-[300px] shrink-0 snap-start flex-col justify-between rounded-[28px] bg-surface p-8 md:w-[380px]">
            <InfoSheetButton sheet="grill" />
            <div>
              <p className="text-sm font-medium text-muted">Coming up</p>
              <h3 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Bissli lands on the next check.</h3>
              <p className="mt-3 text-muted">
                The new BamBot reads every Bissli flavour at every store. Grill first, obviously. Stock shows here from its first run.
              </p>
            </div>
            <WatchButton
              watch="bissli-grill"
              className="mt-8 self-start rounded-full bg-accent px-5 py-2 font-medium text-accent-ink transition-transform active:scale-[0.98]"
            >
              Grill alerts
            </WatchButton>
          </article>
        )}
        {shelf.map((p, i) => {
          const grill = isBissliGrill(p.name);
          const hero = grill && i === 0;
          return (
            <article
              key={p.name}
              className={`relative flex w-[260px] shrink-0 snap-start flex-col rounded-[28px] bg-surface p-6 md:w-[290px] ${
                hero ? "ring-2 ring-accent" : ""
              }`}
            >
              {hero && <InfoSheetButton sheet="grill" />}
              {grill && (
                <span className="absolute top-5 left-5 z-10 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink">
                  Best in class
                </span>
              )}
              <StorePopup
                title={bissliName(p)}
                detail={[p.size, p.price].filter(Boolean).join(", ")}
                rows={storeRows(p, data.stores)}
                className="block w-full"
              >
                {p.image ? <ProductShot src={p.image} alt={bissliName(p)} className="mx-auto aspect-square w-44" /> : <GrillArt />}
                <span className="mt-6 block text-xl leading-snug font-semibold">{bissliName(p)}</span>
                <span className="mt-1 block text-muted">
                  {[p.size, p.price].filter(Boolean).join(", ")}
                  {grill && <span className="block text-sm">Coles calls it BBQ. We let them.</span>}
                </span>
              </StorePopup>
              <p className="mt-auto pt-4 font-medium">
                <StockLine p={p} total={total} />
              </p>
              {hero && (
                <WatchButton
                  watch="bissli-grill"
                  className="mt-4 self-start rounded-full bg-accent px-5 py-2 font-medium text-accent-ink transition-transform active:scale-[0.98]"
                >
                  Grill alerts
                </WatchButton>
              )}
            </article>
          );
        })}
        <div className="w-1 shrink-0" aria-hidden />
      </div>
    </section>
  );
}

/* ── Stores: the whole picture in one matrix ────────────────────────── */
function Cell({ v }: { v: boolean | null | undefined }) {
  if (v === true) return <Check weight="bold" className="mx-auto h-5 w-5 text-ok" aria-label="In stock" />;
  if (v === false) return <X weight="bold" className="mx-auto h-5 w-5 text-warn" aria-label="Sold out" />;
  return <Minus className="mx-auto h-5 w-5 text-muted/60" aria-label="Not checked" />;
}

export function StoresSection({ data, checkedAt }: { data: SiteData; checkedAt: string }) {
  const b100 = data.products.find((p) => p.group === "bamba-100");
  const b25 = data.products.find((p) => p.group === "bamba-25");
  const bissli = data.products.filter((p) => p.group === "bissli");

  return (
    <section id="stores" className="bg-surface px-5 py-24 md:py-32">
      <div className="mx-auto max-w-5xl">
        <Reveal>
          <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Nine stores. One question.</h2>
          <p className="mt-4 text-lg text-muted md:text-xl">Is it there? Every store, as of {checkedAt || "the last check"}.</p>
        </Reveal>

        <Reveal className="relative mt-12 overflow-hidden rounded-[28px] bg-bg">
          <InfoSheetButton sheet="stores" className="top-3 right-4 h-8 w-8 bg-ink/80 text-bg" />
          <div className="hidden grid-cols-[2fr_1fr_1fr_1fr] gap-4 border-b border-line py-4 pr-14 pl-6 text-sm font-medium text-muted md:grid">
            <span>Store</span>
            <span className="text-center">Bamba 100g</span>
            <span className="text-center">Bamba 25g</span>
            <span className="text-center">Bissli flavours</span>
          </div>
          <ul>
            {data.stores.map((s) => {
              const bIn = bissli.filter((p) => p.stock[s.key] === true).length;
              const bKnown = bissli.some((p) => p.stock[s.key] !== null);
              return (
                <li key={s.key} className="grid grid-cols-3 items-center gap-y-3 px-6 py-5 md:grid-cols-[2fr_1fr_1fr_1fr] md:gap-4 md:pr-14 [&+li]:border-t [&+li]:border-line">
                  <div className="col-span-3 md:col-span-1">
                    <p className="text-lg font-semibold">{s.name}</p>
                    <p className="text-sm text-muted">{s.address}</p>
                  </div>
                  <div className="text-center">
                    <span className="mb-1 block text-xs text-muted md:hidden">100g</span>
                    <Cell v={b100?.stock[s.key]} />
                  </div>
                  <div className="text-center">
                    <span className="mb-1 block text-xs text-muted md:hidden">25g</span>
                    <Cell v={b25?.stock[s.key]} />
                  </div>
                  <div className="text-center">
                    <span className="mb-1 block text-xs text-muted md:hidden">Bissli</span>
                    {bKnown ? (
                      <span className={`text-[15px] font-semibold ${bIn ? "text-ok" : "text-warn"}`}>
                        {bIn} of {bissli.length}
                      </span>
                    ) : (
                      <Cell v={null} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Reveal>
        <p className="mt-5 text-sm text-muted">Stock is what Coles shows online for each store. Shelves can disagree. Trust, but verify.</p>
      </div>
    </section>
  );
}

/* ── The rest of the range: the page's one marquee ──────────────────── */
export function RestSection({ data }: { data: SiteData }) {
  const total = data.stores.length;
  const rest = data.products.filter((p) => p.group === "osem-pantry");
  if (!rest.length) return null;
  const loop = [...rest, ...rest];

  return (
    <section id="rest" className="py-24 md:py-32">
      <Reveal className="mx-auto max-w-6xl px-5">
        <h2 className="text-4xl font-semibold tracking-[-0.04em] md:text-6xl">And the rest of the range.</h2>
        <p className="mt-4 max-w-xl text-lg text-muted">Couscous, soup mix, crackers. Everything else that tastes like home. Tap one to see where.</p>
      </Reveal>
      <div className="marquee mt-12 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
        <ul className="marquee-track flex w-max gap-4">
          {loop.map((p, i) => (
            <li key={`${p.name}-${i}`} aria-hidden={i >= rest.length}>
              <StorePopup
                title={p.short}
                detail={[p.size, p.price].filter(Boolean).join(", ")}
                rows={storeRows(p, data.stores)}
                hidden={i >= rest.length}
                className="flex w-[300px] items-center gap-4 rounded-[20px] bg-surface p-4 hover:bg-surface-2"
              >
                <ProductShot src={p.image} alt={p.short} className="h-16 w-16 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.short}</span>
                  <span className="block text-sm text-muted">{[p.size, p.price].filter(Boolean).join(", ")}</span>
                  <span className="block text-sm">
                    <StockLine p={p} total={total} />
                  </span>
                </span>
              </StorePopup>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ── Tech specs: a bento of true facts, said with a straight face ───── */
export function Specs({ image, storeCount }: { image: string | null; storeCount: number }) {
  return (
    <section id="specs" className="px-5 py-24 md:py-32">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Tech specs.</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3 md:grid-rows-[auto_auto_auto]">
          <Reveal className="relative rounded-[28px] bg-accent p-8 text-accent-ink">
            <InfoSheetButton sheet="holon" className="top-5 right-5 h-9 w-9 bg-accent-ink/90 text-accent" />
            <p className="text-6xl font-semibold tracking-[-0.04em]">1964</p>
            <p className="mt-3 text-lg opacity-90">The year Osem first made Bamba, in Holon.</p>
          </Reveal>
          <Reveal delay={0.05} className="flex flex-col justify-between rounded-[28px] bg-surface p-8 md:col-span-2 md:row-span-2">
            <p className="max-w-sm text-2xl font-semibold tracking-[-0.02em]">Corn, puffed. Peanut butter, generously applied.</p>
            <ProductShot src={image} alt="Bamba bag" className="mx-auto mt-6 aspect-square w-64 md:w-80" />
          </Reveal>
          <Reveal delay={0.1} className="rounded-[28px] bg-surface-2 p-8">
            <p className="text-6xl font-semibold tracking-[-0.04em]">50%</p>
            <p className="mt-3 text-lg text-muted">Peanuts. The rest is corn and confidence.</p>
          </Reveal>
          <Reveal delay={0.15} className="rounded-[28px] border border-line p-8">
            <p className="text-6xl font-semibold tracking-[-0.04em]">{storeCount}</p>
            <p className="mt-3 text-lg text-muted">Perth Coles stores. Four checked three times a day, the rest once a day.</p>
          </Reveal>
          <Reveal delay={0.2} className="rounded-[28px] bg-ink p-8 text-bg md:col-span-2">
            <p className="text-4xl font-semibold tracking-[-0.03em]">Bissli Grill</p>
            <p className="mt-3 text-lg opacity-80">Still the best Bissli ever made. Sold at Coles as BBQ. Peer reviewed by everyone who has tried it.</p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
