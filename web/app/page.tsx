import { Footer, Nav } from "@/components/Chrome";
import { BuilderSection } from "@/components/BuilderSection";
import { Intro3D } from "@/components/Intro3D";
import { BambaSection, BissliSection, RestSection, Specs, StoresSection } from "@/components/Sections";
import { RandomPopup } from "@/components/Sheets";
import { Signup } from "@/components/Signup";
import { Statement } from "@/components/Statement";
import { Stats } from "@/components/Stats";
import { getSiteData, getStats, perthTime } from "@/lib/data";
import { siteUrl } from "@/lib/site-url";

export default async function Home() {
  const [data, stats] = await Promise.all([getSiteData(), getStats()]);
  const b100 = data.products.find((p) => p.group === "bamba-100") ?? null;
  const checkedAt = perthTime(data.lastCheck);

  // Structured data for search engines: who we are, and who sponsors us.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "BamBot WA",
        url: `${siteUrl()}/`,
        inLanguage: "en-AU",
        description: "Live Bamba and Bissli stock at nine Perth Coles stores, with free email alerts.",
      },
      {
        "@type": "Organization",
        name: "BamBot WA",
        url: `${siteUrl()}/`,
        logo: `${siteUrl()}/brand/bambot-512.png`,
        email: "bambotwa@gmail.com",
        areaServed: "Perth, Western Australia",
        sponsor: { "@type": "Organization", name: "Train2Aus", url: "https://www.train2aus.com/" },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Nav />
      <main>
        <Intro3D image={b100?.image ?? null} inCount={b100?.inCount ?? 0} storeCount={data.stores.length} checkedAt={checkedAt} />
        <Statement />
        <BambaSection data={data} />
        <BissliSection data={data} />
        <StoresSection data={data} checkedAt={perthTime(data.lastCheck, true)} />
        <RestSection data={data} />
        <BuilderSection />
        <Stats stats={stats} />
        <Specs image={b100?.image ?? null} storeCount={data.stores.length} />
        <Signup stores={data.stores.map((s) => ({ key: s.key, name: s.name }))} />
      </main>
      <Footer />
      <RandomPopup />
    </>
  );
}
