import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  // The stock on the homepage changes several times a day; the builder only changes when we ship.
  return [
    { url: `${siteUrl()}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${siteUrl()}/build`, changeFrequency: "monthly", priority: 0.7 },
  ];
}
