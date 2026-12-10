import Link from "next/link";
import { Showcase } from "./builder/Showcase";
import { Reveal } from "./ui";

const FEATURES = ["Real Bamba and Bissli, real sizes", "Snap any Bissli", "Choose how deep it goes", "Share it with a link"];

/* The Snack Builder, on the homepage: the childhood game of pushing Bissli into Bamba, in 3D. */
export function BuilderSection() {
  return (
    <section id="build" className="overflow-hidden px-5 py-24 md:py-32">
      <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2 md:gap-16">
        <Reveal>
          <p className="text-[15px] font-medium text-accent">New. The Snack Builder.</p>
          <h2 className="mt-3 text-5xl font-semibold tracking-[-0.04em] md:text-7xl">Play with your food.</h2>
          <p className="mt-5 max-w-xl text-lg text-muted md:text-xl">
            Remember pushing a Bissli into a Bamba to make a dog? Now you can do it in 3D, with no crumbs on the couch. Build animals, cars,
            anything. Then send it to the family group.
          </p>
          <ul className="mt-7 flex flex-wrap gap-2">
            {FEATURES.map((f) => (
              <li key={f} className="rounded-full border border-line px-3 py-1 text-[13px] text-muted">
                {f}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/build"
              className="rounded-full bg-accent px-6 py-3 text-[17px] font-medium text-accent-ink transition-transform active:scale-[0.98]"
            >
              Start building
            </Link>
            <Link href="/build?idea=dog" className="rounded-full px-6 py-3 text-[17px] font-medium text-accent transition-colors hover:bg-accent-soft">
              Show me a dog
            </Link>
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <Showcase />
        </Reveal>
      </div>
    </section>
  );
}
