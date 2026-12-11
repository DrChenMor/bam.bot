/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

// Tagged so the blog's analytics show visits from BamBot, and from which spot on the site
const SPONSOR_URL = (spot: string) => `https://www.train2aus.com/?utm_source=bambot&utm_medium=website&utm_campaign=bambot_sponsor&utm_content=${spot}`;

export function Nav() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-line/60">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
            <img src="/brand/bambot-128.png" alt="" width={28} height={28} className="h-7 w-7" />
            BamBot
          </Link>
          <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
          {/* white pill: Train2Aus' logo has dark lettering, so it needs a light backdrop on the dark bar too */}
          <a
            href={SPONSOR_URL("header")}
            target="_blank"
            rel="noopener"
            aria-label="Sponsored by Train2Aus"
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white py-1 pr-2.5 pl-2.5 ring-1 ring-line transition-transform hover:scale-[1.03] active:scale-[0.98]"
          >
            <span className="hidden text-[11px] leading-none font-medium text-neutral-500 sm:inline">Sponsored by</span>
            <img src="/sponsors/train2aus.svg" alt="Train2Aus" width={64} height={18} className="h-[18px] w-auto" />
          </a>
        </div>
        <div className="flex shrink-0 items-center gap-6 text-[14px] text-muted">
          <a href="#bamba" className="hidden hover:text-ink md:inline">Bamba</a>
          <a href="#bissli" className="hidden hover:text-ink md:inline">Bissli</a>
          <a href="#stores" className="hidden hover:text-ink md:inline">Stores</a>
          <Link href="/build" className="hidden hover:text-ink md:inline">Snack Builder</Link>
          <a href="#geeks" className="hidden hover:text-ink lg:inline">Stats</a>
          <a href="#alerts" className="rounded-full bg-accent px-4 py-1.5 font-medium text-accent-ink">Get alerts</a>
        </div>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-14 text-sm text-muted">
      <div className="mx-auto mb-12 flex max-w-6xl flex-col items-center gap-3 text-center">
        <p className="text-[13px]">Sponsored by</p>
        {/* white pill: the logo has dark lettering, so it needs a light backdrop in dark mode too */}
        <a
          href={SPONSOR_URL("footer")}
          target="_blank"
          rel="noopener"
          aria-label="Train2Aus, a blog about moving to and living in Australia"
          className="rounded-full bg-white px-6 py-3 shadow-[0_1px_0_rgb(0_0_0_/_0.04),0_8px_24px_rgb(34_81_209_/_0.08)] ring-1 ring-line transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <img src="/sponsors/train2aus.svg" alt="Train2Aus" width={160} height={45} className="h-9 w-auto" />
        </a>
        <p className="font-[family-name:var(--font-hebrew)] text-[13px]" dir="rtl" lang="he">
          רכבת לאוסטרליה. בלוג על המעבר והחיים באוסטרליה.
        </p>
      </div>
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
          <p className="mt-2">
            Created by{" "}
            <a href="https://www.linkedin.com/in/chenmor/" target="_blank" rel="noopener" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
              Chen Mor
            </a>
          </p>
          <p className="mt-1">All rights reserved to no one.</p>
        </div>
      </div>
    </footer>
  );
}
