import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  // One page; the stock on it changes several times a day.
  return [{ url: `${siteUrl()}/`, changeFrequency: "hourly", priority: 1 }];
}
