import { Footer, Nav } from "@/components/Chrome";
import { Intro3D } from "@/components/Intro3D";
import { BambaSection, BissliSection, RestSection, Specs, StoresSection } from "@/components/Sections";
import { RandomPopup } from "@/components/Sheets";
import { Signup } from "@/components/Signup";
import { Statement } from "@/components/Statement";
import { Stats } from "@/components/Stats";
import { getSiteData, getStats, perthTime } from "@/lib/data";

export default async function Home() {
  const [data, stats] = await Promise.all([getSiteData(), getStats()]);
  const b100 = data.products.find((p) => p.group === "bamba-100") ?? null;
  const checkedAt = perthTime(data.lastCheck);

  return (
    <>
      <Nav />
      <main>
        <Intro3D image={b100?.image ?? null} inCount={b100?.inCount ?? 0} storeCount={data.stores.length} checkedAt={checkedAt} />
        <Statement />
        <BambaSection data={data} />
        <BissliSection data={data} />
        <StoresSection data={data} checkedAt={perthTime(data.lastCheck, true)} />
        <RestSection data={data} />
        <Stats stats={stats} />
        <Specs image={b100?.image ?? null} storeCount={data.stores.length} />
        <Signup stores={data.stores.map((s) => ({ key: s.key, name: s.name }))} />
      </main>
      <Footer />
      <RandomPopup />
    </>
  );
}
