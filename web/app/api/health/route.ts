import { NextResponse } from "next/server";
import { connection } from "next/server";
import { fernetDecrypt, fernetEncrypt } from "@/lib/fernet";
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

  return NextResponse.json({
    env,
    supabase_url_shape: url ? (/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url.trim()) ? "looks right" : "unexpected format") : "missing",
    supabase_key_type: !key ? "missing" : key.trim().startsWith("sb_secret_") ? "new secret key" : key.trim().startsWith("eyJ") ? "legacy key" : "unexpected format",
    supabase_key_has_spaces: key !== key.trim(),
    supabase: db,
    fernet,
    site_url: siteUrl(),
  });
}
