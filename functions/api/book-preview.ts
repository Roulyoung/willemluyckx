import { escapeHtml, sendBrevoEmail } from "../lib/brevo";
import { getAccessToken, parseServiceAccount } from "../lib/googleSheets";
import { newsletterConsentText, newsletterConsentVersion } from "../../src/lib/newsletterConsent";

// Lead magnet: visitor leaves an email address and receives the free preview of the
// TopFit Running Book (introduction + chapters 1-3). Leads are logged in the existing
// `Leads` tab; the newsletter is a separate, optional opt-in stored in `Newsletter`.

const sheetId = "1vd2rMjxAyBDn5lSWLJwBNJ1NI8FD0OlMcQ4WR-diLwA";
const previewPath = "/downloads/TopFit-Running-Boek-preview.pdf";
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const copy = {
  nl: {
    subject: "Je gratis hoofdstukken uit het TopFit Running Boek",
    hi: (name: string) => `Hoi ${name || "daar"},`,
    intro: "Bedankt voor je interesse in het boek van Willem Luijckx. Hier zijn de inleiding en de eerste drie hoofdstukken:",
    button: "Download de gratis hoofdstukken (pdf)",
    upsell: "Het volledige boek (130 pagina’s) krijg je bij elke aankoop, bijvoorbeeld bij een persoonlijk hardloopschema van 12 weken voor €19:",
    upsellLink: "Bekijk het schema van €19",
    sign: "Sportieve groet,<br>Willem Luijckx – TopFit Running",
  },
  en: {
    subject: "Your free chapters from the TopFit Running Book",
    hi: (name: string) => `Hi ${name || "there"},`,
    intro: "Thank you for your interest in Willem Luijckx’s book. Here are the introduction and the first three chapters (in Dutch):",
    button: "Download the free chapters (PDF)",
    upsell: "You receive the full book (130 pages) with every purchase, for example a personal 12-week running plan for €19:",
    upsellLink: "Explore the €19 plan",
    sign: "Best regards,<br>Willem Luijckx – TopFit Running",
  },
  he: {
    subject: "הפרקים החינמיים שלכם מספר TopFit Running",
    hi: (name: string) => `שלום ${name},`,
    intro: "תודה על ההתעניינות בספר של וילם לויצקס. הנה המבוא ושלושת הפרקים הראשונים (בהולנדית):",
    button: "הורדת הפרקים החינמיים (PDF)",
    upsell: "את הספר המלא (130 עמודים) מקבלים עם כל רכישה, למשל תוכנית ריצה אישית ל־12 שבועות ב־€19:",
    upsellLink: "לתוכנית ב־€19",
    sign: "בברכה,<br>וילם לויצקס – TopFit Running",
  },
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  let payload: Record<string, unknown>;
  try {
    const body = await request.text();
    if (body.length > 4096) return reply({ ok: false, error: "Request too large" }, 413);
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply({ ok: false }, 400);
    payload = parsed as Record<string, unknown>;
  } catch {
    return reply({ ok: false, error: "Invalid request" }, 400);
  }

  // Honeypot: pretend success for bots.
  if (payload.website) return reply({ ok: true });

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 120) : "";
  const locale = payload.locale === "nl" ? "nl" : payload.locale === "he" ? "he" : "en";
  const newsletter = payload.newsletter === true && payload.consentVersion === newsletterConsentVersion;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return reply({ ok: false, error: "Valid email required" }, 400);
  }

  const siteUrl = String((env as Record<string, unknown>).SITE_URL ?? "https://topfitrunning.com").trim().replace(/\/$/, "");
  const previewUrl = `${siteUrl}${previewPath}`;
  const schemaUrl = `${siteUrl}/${locale}/${locale === "nl" ? "aanbod" : "offers"}/schema`;
  const c = copy[locale];

  const mail = await sendBrevoEmail(env as Record<string, string>, {
    to: [{ email, name: name || undefined }],
    replyTo: { email: String((env as Record<string, unknown>).BREVO_REPLY_TO_EMAIL ?? "info@topfitrunning.com"), name: "TopFit Running" },
    subject: c.subject,
    htmlContent: `<div${locale === "he" ? ' dir="rtl"' : ""}><p>${escapeHtml(c.hi(name))}</p><p>${c.intro}</p><p><a href="${escapeHtml(previewUrl)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${c.button}</a></p><p>${c.upsell}</p><p><a href="${escapeHtml(schemaUrl)}">${c.upsellLink}</a></p><p>${c.sign}</p></div>`,
    textContent: `${c.hi(name)}\n\n${c.intro}\n${previewUrl}\n\n${c.upsell}\n${schemaUrl}\n\n${c.sign.replace("<br>", "\n")}`,
    tags: ["book-preview", locale],
  });

  const serviceAccount = parseServiceAccount(env as Record<string, unknown>);
  if (serviceAccount?.client_email && serviceAccount.private_key) {
    try {
      const token = await getAccessToken(serviceAccount);
      const append = (range: string, values: string[][]) =>
        fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ values }),
        });
      const now = new Date().toISOString();
      // Leads: lead_id, created_at, source, name, email, phone, locale, interest_type, message, status, notes
      await append("Leads!A:K", [[crypto.randomUUID(), now, "book-preview", name, email, "", locale, "boek-preview", "", mail.ok ? "preview_sent" : "email_failed", newsletter ? `newsletter_optin ${newsletterConsentVersion}` : "no_newsletter"]]);
      if (newsletter) {
        await append("Newsletter!A:G", [[now, email, locale, newsletterConsentVersion, newsletterConsentText(locale), "book-preview", "subscribed"]]);
      }
    } catch {
      // Logging must not block delivery of the preview.
    }
  }

  return reply({ ok: true, emailed: mail.ok, downloadUrl: previewPath });
};
