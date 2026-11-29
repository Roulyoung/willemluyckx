import { escapeHtml, sendBrevoEmail } from "../lib/brevo";

import { getAccessToken, parseServiceAccount } from "../lib/googleSheets";

type StripeSession = {
  id?: string;
  customer_email?: string | null;
  customer_details?: {
    email?: string | null;
    name?: string | null;
    phone?: string | null;
  };
  metadata?: Record<string, string>;
  amount_total?: number | null;
  currency?: string | null;
  payment_status?: string | null;
};

type StripeEvent = {
  id: string;
  type: string;
  data?: {
    object?: StripeSession;
  };
};

const textEncoder = new TextEncoder();
const handledEventTypes = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);
const SHEET_ID = "1vd2rMjxAyBDn5lSWLJwBNJ1NI8FD0OlMcQ4WR-diLwA";

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

const timingSafeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) {
    result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return result === 0;
};

const verifyStripeSignature = async (payload: string, signatureHeader: string, secret: string) => {
  const parts = signatureHeader.split(",").map((part) => part.trim());
  const timestampPart = parts.find((part) => part.startsWith("t="));
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));

  if (!timestampPart || signatures.length === 0) return false;

  const timestamp = Number.parseInt(timestampPart.slice(2), 10);
  if (!Number.isFinite(timestamp)) return false;

  const tolerance = 300;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > tolerance) return false;

  const signedPayload = `${timestamp}.${payload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, textEncoder.encode(signedPayload));
  const expected = bytesToHex(new Uint8Array(digest));

  return signatures.some((signature) => timingSafeEqual(signature, expected));
};

const formatAmount = (amountTotal?: number | null, currency?: string | null) => {
  if (typeof amountTotal !== "number") return null;
  try {
    return new Intl.NumberFormat("nl-NL", {
      style: "currency",
      currency: (currency ?? "EUR").toUpperCase(),
    }).format(amountTotal / 100);
  } catch {
    return `${(amountTotal / 100).toFixed(2)} ${(currency ?? "EUR").toUpperCase()}`;
  }
};

const getProductLabel = (productSlug: string, locale: string) => {
  const labels: Record<string, { nl: string; en: string; he: string }> = {
    schema: { nl: "Persoonlijk hardloopschema (12 weken)", en: "Personal running plan (12 weeks)", he: "תוכנית ריצה אישית (12 שבועות)" },
    loopanalyse: { nl: "Loopanalyse op video", en: "Video running analysis", he: "ניתוח ריצה בווידאו" },
    premium: { nl: "Premium abonnement", en: "Premium subscription", he: "מנוי פרימיום" },
    base: { nl: "Basis abonnement", en: "Base subscription", he: "מנוי בסיסי" },
    "clinic-ticket": { nl: "Clinic ticket", en: "Clinic ticket", he: "כרטיס לסדנה" },
    "stripe-test-1-eur": { nl: "Stripe live testproduct €1", en: "Stripe live test product €1", he: "מוצר בדיקה של Stripe €1" },
  };

  const language = locale === "he" ? "he" : locale === "nl" ? "nl" : "en";
  return labels[productSlug]?.[language] ?? productSlug;
};

const hasPaymentEvent = async (env: Record<string, unknown>, eventId: string) => {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount?.client_email || !serviceAccount.private_key) return false;
  const accessToken = await getAccessToken(serviceAccount);
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent("Payments!A2:A")}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return false;
  const payload = await response.json().catch(() => ({})) as { values?: string[][] };
  return (payload.values ?? []).some((row) => row[0] === eventId);
};

const appendPaymentEvent = async (env: Record<string, unknown>, values: string[]) => {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount?.client_email || !serviceAccount.private_key) return;
  const accessToken = await getAccessToken(serviceAccount);
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent("Payments!A:N")}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ values: [values] }),
  });
  if (!response.ok) throw new Error(`Payment log failed (${response.status})`);
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  const signature = request.headers.get("stripe-signature") ?? "";
  const secret = String(env.STRIPE_WEBHOOK_SECRET ?? "").trim();

  if (!secret) {
    return Response.json({ ok: false, error: "Missing webhook secret" }, { status: 503 });
  }

  const rawBody = await request.text();

  if (!signature) {
    return Response.json({ ok: false, error: "Missing signature" }, { status: 400 });
  }

  const valid = await verifyStripeSignature(rawBody, signature, secret);
  if (!valid) {
    return Response.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!handledEventTypes.has(event.type)) {
    return Response.json({ ok: true, ignored: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const session = event.data?.object ?? {};
  if (event.type === "checkout.session.completed" && session.payment_status && session.payment_status !== "paid") {
    return Response.json(
      { ok: true, ignored: true, pending: true, eventId: event.id, sessionId: session.id ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (await hasPaymentEvent(env as Record<string, unknown>, event.id)) {
      return Response.json({ ok: true, received: true, duplicate: true, eventId: event.id }, { headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    // A temporary log-read failure must not block a valid payment notification.
  }

  const locale = String(session.metadata?.locale ?? "nl").toLowerCase();
  const productSlug = String(session.metadata?.product_slug ?? "").trim() || "unknown";
  const requestedSlug = String(session.metadata?.requested_slug ?? productSlug).trim();
  const customerName = String(session.customer_details?.name ?? session.metadata?.customer_name ?? "").trim();
  const customerEmail = String(session.customer_details?.email ?? session.customer_email ?? "").trim();
  const customerPhone = String(session.customer_details?.phone ?? session.metadata?.phone ?? "").trim();
  const amount = formatAmount(session.amount_total, session.currency);
  const siteUrl = String(env.SITE_URL ?? "https://topfitrunning.com").trim().replace(/\/$/, "");
  const intakeUrl = `${siteUrl}/intake?locale=${locale}&flow=checkout&product=${encodeURIComponent(productSlug)}`;
  // Paid-session link: functions/downloads/[[path]].ts checks the session with Stripe before serving the book.
  const bookUrl = `${siteUrl}/downloads/TopFit-Running-Boek.pdf${session.id ? `?session_id=${encodeURIComponent(session.id)}` : ""}`;
  const isAnalysis = productSlug === "loopanalyse";
  const videoMail = "info@topfitrunning.com";
  const whatsappUrl = `${siteUrl}/wa`;
  const nextStepHtml = isAnalysis
    ? {
        nl: `<p>De volgende stap: stuur je video’s naar Willem.</p><ul><li>Film 1 minuut recht van voren en 1 minuut van opzij, met je hele lichaam in beeld.</li><li>Loop op je gewone, rustige duurlooptempo op een vlakke ondergrond.</li></ul><p>Stuur ze via WhatsApp (<a href="${escapeHtml(whatsappUrl)}">${escapeHtml(whatsappUrl)}</a>) of mail ze naar <a href="mailto:${videoMail}">${videoMail}</a>. Grote bestanden kun je bijvoorbeeld via WeTransfer sturen. Vermeld de naam waarmee je hebt betaald.</p>`,
        en: `<p>Next step: send your videos to Willem.</p><ul><li>Film 1 minute straight from the front and 1 minute from the side, with your whole body in view.</li><li>Run at your normal easy pace on a flat surface.</li></ul><p>Send them by WhatsApp (<a href="${escapeHtml(whatsappUrl)}">${escapeHtml(whatsappUrl)}</a>) or email them to <a href="mailto:${videoMail}">${videoMail}</a>. For large files, use a service such as WeTransfer. Mention the name you paid with.</p>`,
        he: `<p>השלב הבא: שלחו את הסרטונים לווילם.</p><ul><li>צלמו דקה ישר מלפנים ודקה מהצד, כשכל הגוף בתמונה.</li><li>רוצו בקצב הרגיל והנינוח שלכם על משטח ישר.</li></ul><p>שלחו אותם בוואטסאפ (<a href="${escapeHtml(whatsappUrl)}">${escapeHtml(whatsappUrl)}</a>) או בדוא״ל אל <a href="mailto:${videoMail}">${videoMail}</a>. ציינו את השם שבו שילמתם.</p>`,
      }
    : {
        nl: `<p>De volgende stap is je intake invullen:</p><p><a href="${escapeHtml(intakeUrl)}">${escapeHtml(intakeUrl)}</a></p><p>Daarmee kan Willem jouw doelen, achtergrond en belastbaarheid vertalen naar een passend traject.</p>`,
        en: `<p>Your next step is to complete the intake:</p><p><a href="${escapeHtml(intakeUrl)}">${escapeHtml(intakeUrl)}</a></p><p>That helps Willem turn your goals, background and training load into the right path.</p>`,
        he: `<p>השלב הבא הוא מילוי שאלון הקליטה:</p><p><a href="${escapeHtml(intakeUrl)}">${escapeHtml(intakeUrl)}</a></p><p>כך וילם יוכל להתאים את התוכנית למטרות, לרקע ולעומס האימונים שלכם.</p>`,
      };
  const nextStepText = isAnalysis
    ? {
        nl: `Volgende stap: stuur je video's naar Willem.\n- Film 1 minuut recht van voren en 1 minuut van opzij, met je hele lichaam in beeld.\n- Loop op je gewone, rustige duurlooptempo op een vlakke ondergrond.\nStuur ze via WhatsApp (${whatsappUrl}) of mail ze naar ${videoMail}. Vermeld de naam waarmee je hebt betaald.`,
        en: `Next step: send your videos to Willem.\n- Film 1 minute straight from the front and 1 minute from the side, with your whole body in view.\n- Run at your normal easy pace on a flat surface.\nSend them by WhatsApp (${whatsappUrl}) or email them to ${videoMail}. Mention the name you paid with.`,
        he: `השלב הבא: שלחו את הסרטונים לווילם.\n- צלמו דקה ישר מלפנים ודקה מהצד.\n- רוצו בקצב הרגיל והנינוח שלכם.\nשלחו בוואטסאפ (${whatsappUrl}) או בדוא״ל אל ${videoMail}.`,
      }
    : {
        nl: `Volgende stap: vul je intake in:\n${intakeUrl}`,
        en: `Next step: complete your intake:\n${intakeUrl}`,
        he: `השלב הבא: מלאו את שאלון הקליטה:\n${intakeUrl}`,
      };
  const internalRecipient = String(env.BREVO_TO_EMAIL ?? "info@topfitrunning.com").trim();
  const replyToEmail = String(env.BREVO_REPLY_TO_EMAIL ?? "info@topfitrunning.com").trim();
  const productLabel = getProductLabel(productSlug, locale);

  const internalEmail = await sendBrevoEmail(env, {
    to: [{ email: internalRecipient }],
    replyTo: customerEmail ? { email: customerEmail, name: customerName || customerEmail } : undefined,
    subject: locale === "nl" ? `Nieuwe Stripe betaling: ${productLabel}` : `New Stripe payment: ${productLabel}`,
    htmlContent: `
      <h2>${locale === "nl" ? "Nieuwe Stripe betaling" : "New Stripe payment"}</h2>
      <p><strong>Product:</strong> ${escapeHtml(productLabel)}</p>
      <p><strong>Canonical slug:</strong> ${escapeHtml(productSlug)}</p>
      <p><strong>Requested slug:</strong> ${escapeHtml(requestedSlug)}</p>
      <p><strong>${locale === "nl" ? "Naam" : "Name"}:</strong> ${escapeHtml(customerName || "-")}</p>
      <p><strong>Email:</strong> ${escapeHtml(customerEmail || "-")}</p>
      <p><strong>${locale === "nl" ? "Telefoon" : "Phone"}:</strong> ${escapeHtml(customerPhone || "-")}</p>
      <p><strong>${locale === "nl" ? "Bedrag" : "Amount"}:</strong> ${escapeHtml(amount ?? "-")}</p>
      <p><strong>Stripe event:</strong> ${escapeHtml(event.id)}</p>
      <p><strong>Stripe session:</strong> ${escapeHtml(session.id ?? "-")}</p>
      <p><strong>${locale === "nl" ? "Vervolgstap" : "Next step"}:</strong> <a href="${escapeHtml(intakeUrl)}">${escapeHtml(intakeUrl)}</a></p>
      <p><strong>TopFit Running Boek:</strong> <a href="${escapeHtml(bookUrl)}">${escapeHtml(bookUrl)}</a></p>
    `,
    textContent:
      `${locale === "nl" ? "Nieuwe Stripe betaling" : "New Stripe payment"}\n\n` +
      `Product: ${productLabel}\n` +
      `Canonical slug: ${productSlug}\n` +
      `Requested slug: ${requestedSlug}\n` +
      `${locale === "nl" ? "Naam" : "Name"}: ${customerName || "-"}\n` +
      `Email: ${customerEmail || "-"}\n` +
      `${locale === "nl" ? "Telefoon" : "Phone"}: ${customerPhone || "-"}\n` +
      `${locale === "nl" ? "Bedrag" : "Amount"}: ${amount || "-"}\n` +
      `Stripe event: ${event.id}\n` +
      `Stripe session: ${session.id || "-"}\n` +
      `${locale === "nl" ? "Vervolgstap" : "Next step"}: ${intakeUrl}\n` +
      `TopFit Running Boek: ${bookUrl}`,
    tags: ["stripe-payment", productSlug, locale, "internal"],
  });

  const customerEmailResult = customerEmail
    ? await sendBrevoEmail(env, {
        to: [{ email: customerEmail, name: customerName || undefined }],
        replyTo: { email: replyToEmail, name: "TopFit Running" },
        subject:
          locale === "nl"
            ? `Je betaling is ontvangen${productLabel ? ` - ${productLabel}` : ""}`
            : locale === "he" ? `התשלום התקבל${productLabel ? ` - ${productLabel}` : ""}` : `Your payment has been received${productLabel ? ` - ${productLabel}` : ""}`,
        htmlContent:
          locale === "nl"
            ? `<p>Hi ${escapeHtml(customerName || "daar")},</p><p>Je betaling voor <strong>${escapeHtml(productLabel)}</strong> is ontvangen.</p>${nextStepHtml.nl}<h3>Jouw TopFit Running Boek</h3><p>Als onderdeel van je aankoop kun je het boek van Willem hier downloaden:</p><p><a href="${escapeHtml(bookUrl)}">Download het TopFit Running Boek (pdf)</a></p><p>Bewaar deze e-mail, zodat je de downloadlink later terug kunt vinden.</p><p>Team TopFit Running</p>`
            : locale === "he" ? `<div dir="rtl"><p>שלום ${escapeHtml(customerName || "")},</p><p>התשלום עבור <strong>${escapeHtml(productLabel)}</strong> התקבל.</p>${nextStepHtml.he}<h3>ספר TopFit Running שלכם</h3><p>הספר של וילם כלול ברכישה. אפשר להוריד אותו כאן:</p><p><a href="${escapeHtml(bookUrl)}">הורדת ספר TopFit Running (PDF)</a></p><p>שמרו את ההודעה כדי למצוא את הקישור בהמשך.</p><p>צוות TopFit Running</p></div>` : `<p>Hi ${escapeHtml(customerName || "there")},</p><p>Your payment for <strong>${escapeHtml(productLabel)}</strong> has been received.</p>${nextStepHtml.en}<h3>Your TopFit Running Book</h3><p>Your purchase includes Willem's book. Download it here:</p><p><a href="${escapeHtml(bookUrl)}">Download the TopFit Running Book (PDF)</a></p><p>Keep this email so you can find the download link later.</p><p>Team TopFit Running</p>`,
        textContent:
          locale === "nl"
            ? `Hi ${customerName || "daar"},\n\nJe betaling voor ${productLabel} is ontvangen.\n\n${nextStepText.nl}\n\nJouw aankoop bevat ook het TopFit Running Boek van Willem. Download de pdf hier:\n${bookUrl}\n\nBewaar deze e-mail, zodat je de downloadlink later terug kunt vinden.\n\nTeam TopFit Running`
            : locale === "he" ? `שלום ${customerName || ""},\n\nהתשלום עבור ${productLabel} התקבל.\n\n${nextStepText.he}\n\nהרכישה כוללת גם את ספר TopFit Running. הורידו אותו כאן:\n${bookUrl}\n\nצוות TopFit Running` : `Hi ${customerName || "there"},\n\nYour payment for ${productLabel} has been received.\n\n${nextStepText.en}\n\nYour purchase also includes Willem's TopFit Running Book. Download the PDF here:\n${bookUrl}\n\nKeep this email so you can find the download link later.\n\nTeam TopFit Running`,
        tags: ["stripe-payment", productSlug, locale, "customer"],
      })
    : { ok: false as const, skipped: true as const, error: "No customer email available" };

  try {
    await appendPaymentEvent(env as Record<string, unknown>, [
      event.id,
      session.id ?? "",
      event.type,
      "completed",
      productSlug,
      customerName,
      customerEmail,
      customerPhone,
      amount ?? "",
      session.currency ?? "",
      locale,
      new Date().toISOString(),
      "awaiting_intake",
      intakeUrl,
    ]);
  } catch {
    // Email delivery remains the primary webhook response; the payment log can be reconciled later.
  }

  return Response.json(
    {
      ok: true,
      received: true,
      eventId: event.id,
      sessionId: session.id ?? null,
      productSlug,
      internalEmail,
      customerEmail: customerEmailResult,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
};
