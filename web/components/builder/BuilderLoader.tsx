"use client";

import dynamic from "next/dynamic";

// three.js only runs in the browser.
const Builder = dynamic(() => import("./Builder"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--muted)]">Warming up the snacks…</div>
  ),
});

export function BuilderLoader() {
  return <Builder />;
}
