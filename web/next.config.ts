import type { NextConfig } from "next";

// The site's real address (set SITE_URL in Vercel). Once it is a custom domain, visits to the old
// Vercel address are sent there for good, so Google moves everything over to the new domain.
const OLD_HOST = "bambot-sage.vercel.app";
const site = (process.env.SITE_URL ?? "").trim().replace(/\/$/, "");
const siteOrigin = site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : "";
const moveOldHost = siteOrigin && new URL(siteOrigin).host !== OLD_HOST;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      ...(moveOldHost
        ? [{ source: "/:path*", has: [{ type: "host" as const, value: OLD_HOST }], destination: `${siteOrigin}/:path*`, permanent: true }]
        : []),
      // Unsubscribe links in emails sent before the move point at "/?token=..."
      {
        source: "/",
        has: [{ type: "query", key: "token" }],
        destination: "/unsubscribe",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
