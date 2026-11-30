import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { siteUrl } from "@/lib/site-url";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const TITLE = "BamBot WA. Bamba, located.";
const DESCRIPTION =
  "Live Bamba and Bissli stock at nine Perth Coles stores, checked three times a day. Free email alerts for the Jewish community of Western Australia.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: TITLE, template: "%s. BamBot WA" },
  description: DESCRIPTION,
  applicationName: "BamBot WA",
  keywords: [
    "Bamba", "Bissli", "Bissli Grill", "Osem", "Coles", "Perth", "Western Australia", "WA",
    "Dianella", "Mirrabooka", "Yokine", "kosher", "Israeli snacks", "stock alerts", "במבה", "ביסלי",
  ],
  category: "food",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: "BamBot WA",
    url: "/",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" className={`${geistSans.variable} antialiased`}>
      <body className="min-h-[100dvh]">{children}</body>
    </html>
  );
}
