// Guards the full TopFit Running Book. Every other file under /downloads (such as the
// free preview) is passed straight through to the static assets.
//
// The full book is only served for a Stripe Checkout Session that is complete and paid.
// The session id travels in the download link of the confirmation email and success page.
// Rollback: delete this file; the PDF in public/downloads is then public again.

type Env = { STRIPE_SECRET_KEY?: string; ASSETS: Fetcher };

const protectedFiles = new Set(["TopFit-Running-Boek.pdf"]);
const sessionPattern = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;

const isPaidSession = async (secretKey: string, sessionId: string) => {
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
  });
  if (!response.ok) return false;
  const session = (await response.json()) as { status?: string; payment_status?: string };
  return session.status === "complete" && (session.payment_status === "paid" || session.payment_status === "no_payment_required");
};

const deniedPage = (siteUrl: string) =>
  new Response(
    `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Download niet beschikbaar | TopFit Running</title>
<style>body{font-family:system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1.25rem;line-height:1.6;color:#0f172a}a{color:#1d4ed8}</style></head>
<body><h1>Deze downloadlink werkt niet (meer)</h1>
<p>Het volledige TopFit Running Boek is onderdeel van een aankoop. Gebruik de link uit je bevestigingsmail.</p>
<p>Heb je iets gekocht en werkt de link niet? Mail <a href="mailto:info@topfitrunning.com?subject=Downloadlink%20boek">info@topfitrunning.com</a>, dan sturen we je een nieuwe link.</p>
<p>Nog niets gekocht? <a href="${siteUrl}/nl#boek-preview">Download gratis de eerste hoofdstukken</a>.</p></body></html>`,
    { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, params } = context;
  const path = Array.isArray(params.path) ? params.path.join("/") : String(params.path ?? "");
  if (!protectedFiles.has(path)) return context.next();

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id") ?? "";
  const secretKey = String(env.STRIPE_SECRET_KEY ?? "").trim();

  let allowed = false;
  if (secretKey && sessionPattern.test(sessionId)) {
    try {
      allowed = await isPaidSession(secretKey, sessionId);
    } catch {
      allowed = false;
    }
  }
  if (!allowed) return deniedPage(url.origin);

  const assetUrl = new URL(url);
  assetUrl.search = "";
  const asset = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: "GET" }));
  if (!asset.ok) return asset;
  const headers = new Headers(asset.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", "noindex");
  headers.set("Content-Disposition", 'attachment; filename="TopFit-Running-Boek.pdf"');
  return new Response(asset.body, { status: 200, headers });
};
