// Preflight for the website side: does the new-style Supabase secret key work with supabase-js?
// Reads/writes only a test row; prints no email addresses.
import { createClient } from "@supabase/supabase-js";

const key = process.env.SUPABASE_KEY_NEW;
if (!key) {
  console.log("⚠️ New Supabase key (website): skipped (no SUPABASE_KEY_NEW secret)");
  process.exit(0);
}
const db = createClient(process.env.SUPABASE_URL, key, { auth: { persistSession: false } });
const email = "bambot-preflight-web@example.invalid";
try {
  const read = await db.from("subscribers").select("email", { count: "exact", head: true });
  if (read.error) throw read.error;
  const ins = await db.from("subscribers").insert({
    email, mode: "weekly", notify_on_change_only: true,
    store_preference: "all", product_size_preference: "bissli-grill", include_facts: false,
  });
  if (ins.error) throw ins.error;
  console.log(`✅ New Supabase key (website): works with supabase-js, ${read.count} subscribers, test row written`);
} catch (e) {
  console.log(`❌ New Supabase key (website): ${e.message ?? e}`);
  process.exitCode = 1;
} finally {
  await db.from("subscribers").delete().eq("email", email);
}
