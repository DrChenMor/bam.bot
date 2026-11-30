import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

// The preview card for WhatsApp, Facebook, iMessage, X, etc.
export const alt = "BamBot WA. Bamba, located. Live Bamba and Bissli stock at nine Perth Coles stores.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const pub = path.join(process.cwd(), "public");
  const [logo, sponsor] = await Promise.all([
    readFile(path.join(pub, "brand", "bambot-512.png")),
    readFile(path.join(pub, "sponsors", "train2aus.svg")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const sponsorSrc = `data:image/svg+xml;base64,${sponsor.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(70% 90% at 78% 55%, #17203d 0%, #0b0b0d 70%)",
          color: "#f5f5f7",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 30, color: "#a1a1a6" }}>
            <span style={{ fontWeight: 700, color: "#f5f5f7" }}>BamBot</span>
            <span style={{ marginLeft: 10 }}>WA</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: -5, lineHeight: 1 }}>Bamba.</div>
            <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: -5, lineHeight: 1, color: "#5b82ff" }}>Located.</div>
            <div style={{ marginTop: 28, fontSize: 32, color: "#a1a1a6", lineHeight: 1.3, maxWidth: 640 }}>
              Live Bamba and Bissli stock at nine Perth Coles stores. Free alerts.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", fontSize: 22, color: "#a1a1a6" }}>
            <span style={{ marginRight: 14 }}>Sponsored by</span>
            <div style={{ display: "flex", background: "#ffffff", borderRadius: 999, padding: "10px 20px" }}>
              <img src={sponsorSrc} width={150} height={42} alt="" />
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 400 }}>
          <img src={logoSrc} width={400} height={400} alt="" />
        </div>
      </div>
    ),
    size,
  );
}
