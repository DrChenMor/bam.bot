import "server-only";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

export function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

export function siteUrl() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function sendMail(to: string, subject: string, html: string) {
  const user = process.env.SMTP_USER;
  if (!user) throw new Error("SMTP is not configured");
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_SERVER ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: false,
    auth: { user, pass: process.env.SMTP_PASS },
  });
  const from = process.env.FROM_EMAIL ?? user;
  await transport.sendMail({ from: `BamBot WA <${from}>`, to, subject, html });
}

const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue',Helvetica,Arial,sans-serif";

/** Short Apple-style email shell, matching the bot's emails. */
export function emailShell(title: string, body: string, footer = "") {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;font-family:${FONT};color:#1d1d1f">
<tr><td style="padding:22px 24px 0;font-size:13px;color:#6e6e73"><b style="color:#1d1d1f">BamBot</b> WA</td></tr>
<tr><td align="center" style="padding:44px 24px 8px;font-size:40px;line-height:1.1;font-weight:700;letter-spacing:-0.03em">${title}</td></tr>
<tr><td style="padding:12px 24px 0;font-size:17px;line-height:1.5;color:#1d1d1f">${body}</td></tr>
<tr><td style="padding:36px 24px 40px"><div style="border-top:1px solid #d2d2d7;padding-top:16px;font-size:12px;line-height:1.6;color:#86868b">
BamBot is a free, volunteer-run service for the WA community. Not affiliated with Coles or Osem.${footer ? "<br>" + footer : ""}
<br>Sponsored by <a href="https://www.train2aus.com/?utm_source=bambot&utm_medium=sponsor" style="color:#2251d1;text-decoration:none">Train2Aus</a>, a blog about moving to and living in Australia.</div></td></tr>
</table></td></tr></table></body></html>`;
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
