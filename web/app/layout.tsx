import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { siteUrl } from "@/lib/site-url";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "BamBot WA. Bamba, located.",
  description:
    "Live Bamba and Bissli stock at nine Perth Coles stores, checked all day. Free alerts for the WA community.",
  icons: { icon: "/bamlogo.png" },
  openGraph: {
    title: "BamBot WA. Bamba, located.",
    description: "Live Bamba and Bissli stock at nine Perth Coles stores. Free alerts.",
    images: ["/bamlogo.png"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} antialiased`}>
      <body className="min-h-[100dvh]">{children}</body>
    </html>
  );
}
