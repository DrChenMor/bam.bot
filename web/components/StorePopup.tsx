"use client";

import { X } from "@phosphor-icons/react";
import { useRef, type ReactNode } from "react";

export type StoreRow = { name: string; state: boolean | null };

/** Wraps a product card: tap it to see which stores have it. */
export function StorePopup({
  title,
  detail,
  rows,
  children,
  className = "",
  hidden = false,
}: {
  title: string;
  detail: string;
  rows: StoreRow[];
  children: ReactNode;
  className?: string;
  /** decorative duplicate (the marquee's second copy): not focusable */
  hidden?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const inStock = rows.filter((r) => r.state === true);
  const soldOut = rows.filter((r) => r.state === false);
  const unknown = rows.filter((r) => r.state === null);

  return (
    <>
      <button
        type="button"
        tabIndex={hidden ? -1 : undefined}
        aria-label={`${title}: see which stores have it`}
        onClick={() => ref.current?.showModal()}
        className={`text-left transition-transform active:scale-[0.98] ${className}`}
      >
        {children}
      </button>
      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="sheet m-auto w-[min(92vw,520px)] rounded-[28px] bg-bg p-0 text-ink"
      >
        <div className="relative px-7 pt-12 pb-9">
          <button
            type="button"
            autoFocus
            aria-label="Close"
            onClick={() => ref.current?.close()}
            className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-ink transition-colors hover:bg-line"
          >
            <X weight="bold" className="h-4 w-4" />
          </button>
          <h3 className="pr-10 text-3xl leading-tight font-semibold tracking-[-0.03em]">{title}</h3>
          <p className="mt-1 text-muted">{detail}</p>

          <StoreGroup label="In stock" rows={inStock} tone="text-ok" empty="Not in stock anywhere we checked." />
          {soldOut.length > 0 && <StoreGroup label="Sold out or not sold online" rows={soldOut} tone="text-warn" />}
          {unknown.length > 0 && <StoreGroup label="Not checked yet" rows={unknown} tone="text-muted" />}
        </div>
      </dialog>
    </>
  );
}

function StoreGroup({ label, rows, tone, empty }: { label: string; rows: StoreRow[]; tone: string; empty?: string }) {
  return (
    <div className="mt-6">
      <p className={`text-sm font-semibold ${tone}`}>{label}</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-[15px] text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {rows.map((r) => (
            <li key={r.name} className="rounded-full border border-line px-3 py-1 text-[15px]">
              {r.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
