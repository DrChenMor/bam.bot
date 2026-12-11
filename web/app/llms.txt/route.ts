import { siteUrl } from "@/lib/site-url";

// A plain-text guide to the site for AI assistants (llmstxt.org).
export function GET() {
  const site = siteUrl();
  const body = `# BamBot WA

> A free, volunteer-run tracker of Bamba and Bissli (Osem's Israeli snacks) stock at nine Perth Coles stores in Western Australia, checked three times a day, with free email alerts. Made for the Jewish community of WA. Not affiliated with Coles or Osem.

## Pages

- [Stock tracker](${site}/): which Perth Coles stores have Bamba and Bissli in stock right now, when they were last checked, and a sign-up for email alerts when stock comes back.
- [Snack Builder](${site}/build): a free 3D game in the browser. Push Bissli (Grill, Falafel, Smokey, Onion ring) into Bamba to build animals, then share them as a link. No sign-up, works on phones.

## Notes

- Stock is what Coles shows online and can change without notice.
- Contact: bambotwa@gmail.com
- Sponsored by Train2Aus (https://www.train2aus.com), a Hebrew blog about moving to and living in Australia.
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
