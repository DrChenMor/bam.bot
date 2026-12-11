import type { Metadata } from "next";
import { Suspense } from "react";
import { Nav } from "@/components/Chrome";
import { UnsubscribeForm } from "./UnsubscribeForm";

// Crawlable on purpose (not blocked in robots.txt), so Google can read the noindex and keep it out of results.
export const metadata: Metadata = { title: "Unsubscribe", alternates: { canonical: "/unsubscribe" }, robots: { index: false, follow: false } };

export default function UnsubscribePage() {
  return (
    <>
      <Nav />
      <main className="flex min-h-[80dvh] items-center px-5 py-20">
        <div className="mx-auto w-full max-w-xl text-center">
          <Suspense fallback={<div className="mx-auto h-40 max-w-md animate-pulse rounded-[28px] bg-surface" />}>
            <UnsubscribeForm />
          </Suspense>
        </div>
      </main>
    </>
  );
}
