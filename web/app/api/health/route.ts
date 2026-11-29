import { NextResponse } from "next/server";
import { connection } from "next/server";
import { fernetDecrypt, fernetEncrypt } from "@/lib/fernet";
import nodemailer from "nodemailer";
import { siteUrl, supabase } from "@/lib/server";

/*
 * Setup check: which settings exist (yes/no only, never values) and whether
 * Supabase and the encryption key actually work. Writes nothing, sends nothing.
 */
export async function GET() {
  await connection(); // always run fresh, never cached

  const env = Object.fromEntries(
    ["SUPABASE_URL", "SUPABASE_KEY", "FERNET_KEY", "SMTP_SERVER", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "FROM_EMAIL", "SITE_URL"].map((k) => [
      k,
      Boolean(process.env[k]?.trim()),
    ]),
  );
  const url = process.env.SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_KEY ?? "";

  let db = "not checked";
  try {
    const r = await supabase().from("subscribers").select("email", { count: "exact", head: true });
    db = r.error ? `error: ${r.error.message || r.error.code || "unknown"}` : `ok (${r.count} subscribers)`;
  } catch (e) {
    db = `error: ${e instanceof Error ? e.message : String(e)}`;
  }

  let fernet = "missing";
  try {
    fernet = fernetDecrypt(fernetEncrypt("check")) === "check" ? "ok" : "broken";
  } catch (e) {
    fernet = `error: ${e instanceof Error ? e.message : String(e)}`;
  }

  // Gmail: log in and stop (verify() sends nothing).
  let smtp = "missing settings";
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      await nodemailer
        .createTransport({
          host: process.env.SMTP_SERVER ?? "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT ?? 587),
          secure: false,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        })
        .verify();
      smtp = "ok (logged in, nothing sent)";
    } catch (e) {
      smtp = `error: ${e instanceof Error ? e.message : String(e)}`.replace(process.env.SMTP_PASS ?? "\u0000", "***");
    }
  }
  const pass = process.env.SMTP_PASS ?? "";

  return NextResponse.json({
    smtp,
    smtp_pass_shape: !pass ? "missing" : /^[a-z]{16}$/i.test(pass.replace(/\s/g, "")) ? (/\s/.test(pass) ? "16 letters, with spaces" : "16 letters") : `unexpected (${pass.length} characters)`,
    smtp_from_matches_user: (process.env.FROM_EMAIL ?? process.env.SMTP_USER) === process.env.SMTP_USER,
    env,
    supabase_url_shape: url ? (/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url.trim()) ? "looks right" : "unexpected format") : "missing",
    supabase_key_type: !key ? "missing" : key.trim().startsWith("sb_secret_") ? "new secret key" : key.trim().startsWith("eyJ") ? "legacy key" : "unexpected format",
    supabase_key_has_spaces: key !== key.trim(),
    supabase: db,
    fernet,
    site_url: siteUrl(),
  });
}
