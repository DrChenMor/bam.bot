import type { NextConfig } from "next";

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
