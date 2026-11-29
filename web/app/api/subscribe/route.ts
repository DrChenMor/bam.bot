import { NextResponse } from "next/server";
import { makeUnsubscribeToken } from "@/lib/fernet";
import { EMAIL_RE, emailShell, escapeHtml, sendMail, siteUrl, supabase } from "@/lib/server";

// How much email, from calm to obsessed. Maps onto the existing Supabase columns.
const FREQUENCIES = {
  weekly: { mode: "weekly", notify_on_change_only: true, label: "Weekly roundup (Sundays)" },
  daily: { mode: "daily", notify_on_change_only: true, label: "Daily roundup (3pm)" },
  restock: { mode: "restock", notify_on_change_only: true, label: "Restocks only" },
  immediate: { mode: "immediate", notify_on_change_only: true, label: "Every change" },
  "every-check": { mode: "immediate", notify_on_change_only: false, label: "Every check" },
} as const;

const WATCHES = ["bamba-100", "bamba-25", "bamba-flavours", "bissli", "bissli-grill", "osem-pantry"];
const WATCH_LABELS: Record<string, string> = {
  "bamba-100": "Bamba 100g",
  "bamba-25": "Bamba 25g",
  "bamba-flavours": "More Bamba",
  bissli: "Bissli",
  "bissli-grill": "Bissli Grill (BBQ)",
  "osem-pantry": "The rest of the range",
};

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  // Honeypot: people never fill this hidden field, bots do.
  if (body.company) return NextResponse.json({ status: "created" });

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 });
  }
  const freq = FREQUENCIES[String(body.frequency) as keyof typeof FREQUENCIES];
  if (!freq) return NextResponse.json({ error: "Pick how often you want emails." }, { status: 400 });

  const watches = (Array.isArray(body.watches) ? body.watches : []).map(String).filter((w) => WATCHES.includes(w));
  if (!watches.length) return NextResponse.json({ error: "Pick at least one thing to follow." }, { status: 400 });

  const stores = (Array.isArray(body.stores) ? body.stores : [])
    .map(String)
    .filter((s) => /^[a-z-]{2,40}$/.test(s))
    .slice(0, 20);
  if (!stores.length) return NextResponse.json({ error: "Pick at least one store." }, { status: 400 });

  const row = {
    email,
    mode: freq.mode,
    notify_on_change_only: freq.notify_on_change_only,
    product_size_preference: watches.join(","),
    store_preference: stores.join(","),
    include_facts: Boolean(body.facts),
  };

  try {
    const db = supabase();
    const existing = await db.from("subscribers").select("email").eq("email", email).limit(1);
    if (existing.error) throw existing.error;
    const isNew = !existing.data?.length;
    const write = isNew
      ? await db.from("subscribers").insert(row)
      : await db.from("subscribers").update(row).eq("email", email);
    if (write.error) throw write.error;

    try {
      const link = `${siteUrl()}/unsubscribe?token=${encodeURIComponent(makeUnsubscribeToken(email))}`;
      const html = emailShell(
        isNew ? "You're in." : "Updated.",
        `<p style="margin:0 0 14px">${isNew ? "Welcome to BamBot. From now on, you'll know." : "Your BamBot settings are saved."}</p>
         <p style="margin:0;color:#6e6e73;font-size:15px;line-height:1.7">
           <b style="color:#1d1d1f">How often:</b> ${escapeHtml(freq.label)}<br>
           <b style="color:#1d1d1f">Following:</b> ${escapeHtml(watches.map((w) => WATCH_LABELS[w]).join(", "))}<br>
           <b style="color:#1d1d1f">Stores:</b> ${escapeHtml(String(stores.length))} selected</p>
         <p style="margin:22px 0 0;font-size:15px">Keep it nutty.</p>`,
        `<a href="${link}" style="color:#2251d1;text-decoration:none">Unsubscribe</a>`,
      );
      await sendMail(email, isNew ? "👋 Welcome to BamBot WA" : "✅ BamBot settings updated", html);
    } catch (e) {
      console.error("welcome email failed", e);
    }

    return NextResponse.json({ status: isNew ? "created" : "updated" });
  } catch (e) {
    console.error("subscribe failed", e);
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
  }
}
