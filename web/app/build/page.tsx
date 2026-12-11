import type { Metadata } from "next";
import { BuilderLoader } from "@/components/builder/BuilderLoader";
import { siteUrl } from "@/lib/site-url";

const TITLE = "Snack Builder. Build animals out of Bamba and Bissli, in 3D";
const DESCRIPTION =
  "The childhood game of pushing Bissli into Bamba, in 3D. Snap Grill, Falafel, Smokey and Onion ring Bissli into real-size Bamba, build a dog, a giraffe or a car, and share it with a link. Free, no sign-up, works on phones.";

export const metadata: Metadata = {
  title: { absolute: "Snack Builder. Bamba and Bissli in 3D. BamBot WA" },
  description: DESCRIPTION,
  keywords: [
    "Bamba", "Bissli", "Snack Builder", "Bamba game", "Bissli game", "Bamba and Bissli animals", "3D builder for kids",
    "Israeli snacks", "Osem", "kids game", "במבה", "ביסלי", "משחק במבה", "חיות מבמבה וביסלי",
  ],
  alternates: { canonical: "/build" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: "BamBot WA",
    url: "/build",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  robots: { index: true, follow: true },
};

export default function BuildPage() {
  const url = `${siteUrl()}/build`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": ["WebApplication", "VideoGame"],
    name: "BamBot Snack Builder",
    url,
    description: DESCRIPTION,
    applicationCategory: "GameApplication",
    genre: ["Building", "Sandbox", "Kids"],
    gamePlatform: "Web browser",
    operatingSystem: "Any",
    inLanguage: "en",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "AUD" },
    publisher: { "@type": "Organization", name: "BamBot WA", url: siteUrl() },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* The builder is a 3D canvas that only draws in the browser, so this is what search engines and screen readers read. */}
      <div className="sr-only">
        <h1>Snack Builder: build animals out of Bamba and Bissli, in 3D</h1>
        <p>{DESCRIPTION}</p>
        <p>
          Pick a Bissli (Grill, Falafel, Smokey or Onion ring) and tap a Bamba to push it in. Hold a piece to move it, turn gravity on to see if
          your animal stands, then send it to friends as a link or a photo.
        </p>
        <p>
          Made by <a href={siteUrl()}>BamBot WA</a>, the free Bamba and Bissli stock tracker for Perth Coles stores.
        </p>
      </div>
      <BuilderLoader />
    </>
  );
}
