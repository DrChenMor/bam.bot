import { NextResponse } from "next/server";
import { makeUnsubscribeToken, readUnsubscribeToken } from "@/lib/fernet";
import { EMAIL_RE, emailShell, sendMail, siteUrl, supabase } from "@/lib/server";

/*
 * POST { token }  -> unsubscribe the email inside a signed link.
 * POST { email }  -> email that address a fresh unsubscribe link
 *                   (so nobody can unsubscribe someone else by typing their email).
 */
export async function POST(req: Request) {
  let body: { token?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  try {
    if (body.token) {
      const email = readUnsubscribeToken(String(body.token));
      if (!email) return NextResponse.json({ error: "This link is invalid or expired." }, { status: 400 });
      const res = await supabase().from("subscribers").delete().eq("email", email);
      if (res.error) throw res.error;
      // Older rows may not be lowercase.
      if (email !== email.toLowerCase()) await supabase().from("subscribers").delete().eq("email", email.toLowerCase());
      return NextResponse.json({ status: "unsubscribed", email });
    }

    const email = String(body.email ?? "").trim();
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 });

    const found = await supabase().from("subscribers").select("email").in("email", [email, email.toLowerCase()]).limit(1);
    if (found.error) throw found.error;
    if (found.data?.length) {
      const link = `${siteUrl()}/unsubscribe?token=${encodeURIComponent(makeUnsubscribeToken(found.data[0].email))}`;
      await sendMail(
        found.data[0].email,
        "Your BamBot unsubscribe link",
        emailShell(
          "Leaving so soon?",
          `<p style="margin:0 0 22px">Someone (hopefully you) asked to stop BamBot emails for this address.</p>
           <p style="margin:0"><a href="${link}" style="display:inline-block;background:#2251d1;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:980px">Unsubscribe</a></p>
           <p style="margin:22px 0 0;color:#6e6e73;font-size:15px">If that wasn't you, ignore this. Nothing changes.</p>`,
        ),
      );
    }
    // Same answer either way, so this can't be used to check who is subscribed.
    return NextResponse.json({ status: "sent" });
  } catch (e) {
    console.error("unsubscribe failed", e);
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
  }
}
