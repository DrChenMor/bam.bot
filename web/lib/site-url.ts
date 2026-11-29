/** SITE_URL with or without "https://" (Vercel users often paste just the domain). */
export function siteUrl() {
  const raw = (process.env.SITE_URL ?? "").trim().replace(/\/$/, "");
  if (!raw) return "http://localhost:3000";
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}
