import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BamBot WA",
    short_name: "BamBot",
    description: "Live Bamba and Bissli stock at Perth Coles stores.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0b0d",
    theme_color: "#2251d1",
    icons: [
      { src: "/brand/bambot-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/bambot-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
