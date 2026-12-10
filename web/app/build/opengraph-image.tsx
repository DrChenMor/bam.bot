import { ImageResponse } from "next/og";

// The preview card when someone shares /build (or a build link) on WhatsApp, iMessage, Facebook, X...
export const alt = "BamBot Snack Builder. Build animals out of Bamba and Bissli, in 3D.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BAMBA = "linear-gradient(180deg, #f6d48a 0%, #e0a845 55%, #b97a2a 100%)";
const BISSLI = "linear-gradient(90deg, #8a5a24 0%, #c08a45 50%, #7d4f1e 100%)";

/** A piece of the dog: a rounded bar, placed by its centre and turned by `deg`. */
function Bar({ x, y, w, h, deg = 0, bg }: { x: number; y: number; w: number; h: number; deg?: number; bg: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: Math.min(w, h) / 2,
        background: bg,
        transform: `rotate(${deg}deg)`,
        boxShadow: "0 10px 24px rgba(0,0,0,0.35)",
      }}
    />
  );
}

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(60% 80% at 75% 55%, #3a2a10 0%, #0b0b0d 72%)",
          color: "#f5f5f7",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 30, color: "#a1a1a6" }}>
            <span style={{ fontWeight: 700, color: "#f5f5f7" }}>BamBot</span>
            <span style={{ marginLeft: 10 }}>Snack Builder</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 100, fontWeight: 700, letterSpacing: -5, lineHeight: 1 }}>Play with</div>
            <div style={{ fontSize: 100, fontWeight: 700, letterSpacing: -5, lineHeight: 1, color: "#f2b443" }}>your food.</div>
            <div style={{ marginTop: 28, fontSize: 32, color: "#a1a1a6", lineHeight: 1.3, maxWidth: 600 }}>
              Push Bissli into Bamba and build anything, in 3D. Free, no crumbs.
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#a1a1a6" }}>Free · No sign-up · Works on phones</div>
        </div>

        {/* an original little dog, made of one Bamba body, a Bamba head and Bissli legs, tail and ears */}
        <div style={{ display: "flex", position: "relative", width: 440, height: 500 }}>
          <Bar x={115} y={360} w={22} h={150} deg={8} bg={BISSLI} />
          <Bar x={165} y={365} w={22} h={150} deg={-6} bg={BISSLI} />
          <Bar x={265} y={365} w={22} h={150} deg={6} bg={BISSLI} />
          <Bar x={315} y={360} w={22} h={150} deg={-8} bg={BISSLI} />
          <Bar x={50} y={235} w={20} h={110} deg={-40} bg={BISSLI} />
          <Bar x={215} y={275} w={300} h={96} deg={-3} bg={BAMBA} />
          <Bar x={345} y={200} w={26} h={80} deg={20} bg={BISSLI} />
          <Bar x={360} y={150} w={170} h={84} deg={-28} bg={BAMBA} />
          <Bar x={330} y={95} w={22} h={60} deg={-20} bg={BISSLI} />
          <Bar x={372} y={88} w={22} h={60} deg={18} bg={BISSLI} />
        </div>
      </div>
    ),
    size,
  );
}
