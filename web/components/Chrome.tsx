/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

export function Nav() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-line/60">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <img src="/bamlogo.png" alt="" className="h-7 w-7 rounded-full" />
          BamBot
        </Link>
        <div className="flex items-center gap-6 text-[14px] text-muted">
          <a href="#bamba" className="hidden hover:text-ink sm:inline">Bamba</a>
          <a href="#bissli" className="hidden hover:text-ink sm:inline">Bissli</a>
          <a href="#stores" className="hidden hover:text-ink sm:inline">Stores</a>
          <a href="#geeks" className="hidden hover:text-ink md:inline">Stats</a>
          <a href="#alerts" className="rounded-full bg-accent px-4 py-1.5 font-medium text-accent-ink">Get alerts</a>
        </div>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-14 text-sm text-muted">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <p className="text-base font-semibold text-ink">BamBot WA</p>
          <p className="mt-2 max-w-md leading-relaxed">
            A free, volunteer-run project for the Jewish community of Western Australia. Not affiliated with Coles or Osem. Stock is what Coles
            shows online and can change without notice.
          </p>
          <p className="mt-4 font-[family-name:var(--font-hebrew)] text-base text-ink" dir="rtl" lang="he">
            מוזמנים להזמין אותי לשבת. במבה יבשה בלבד, או ביסלי גריל.
          </p>
        </div>
        <div>
          <p className="font-medium text-ink">Contact</p>
          <a href="mailto:bambotwa@gmail.com" className="mt-2 block hover:text-ink">bambotwa@gmail.com</a>
          <Link href="/unsubscribe" className="mt-1 block hover:text-ink">Unsubscribe</Link>
        </div>
        <div>
          <p className="font-medium text-ink">Credits</p>
          <p className="mt-2">Created by Chen Mor</p>
          <p className="mt-1">All rights reserved to no one.</p>
        </div>
      </div>
    </footer>
  );
}
