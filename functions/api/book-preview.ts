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
    intro: "Bedankt voor je interesse in het boek van Willem Luijckx. Hieronder vind je de inleiding en de eerste drie hoofdstukken. Veel leesplezier!",
    button: "Download de gratis hoofdstukken (pdf)",
    planTitle: "Het volledige boek én een schema op maat",
    upsell: "Het volledige boek (130 pagina’s) krijg je bij elke aankoop. De makkelijkste start is een persoonlijk hardloopschema van 12 weken voor €19, afgestemd op jouw afstand, niveau en doel.",
    upsellLink: "Bekijk het schema van €19",
    moreTitle: "Meer persoonlijke hulp van Willem",
    analysis: "<strong>Loopanalyse op video – €100.</strong> Stuur 1 minuut video van voren en 1 minuut van opzij. Willem analyseert je looptechniek en stuurt je een persoonlijke video terug met uitleg en oefeningen.",
    analysisLink: "Meer over de loopanalyse",
    zoom: "<strong>Persoonlijke Zoom Check – €40.</strong> 30 minuten één-op-één over je tempo’s, opbouw, techniek of herstel.",
    zoomLink: "Plan een Zoom Check",
    allLink: "Bekijk al het aanbod (ook training, clinics en lezingen)",
    newsletterTitle: "Tips van Willem in je mailbox?",
    newsletterInvite: "Je bent nog niet aangemeld voor de nieuwsbrief. Daarin deelt Willem trainingstips, nieuwe blogs en data van clinics. Aanmelden kan onderaan elke pagina:",
    newsletterLink: "Aanmelden voor de nieuwsbrief",
    newsletterDone: "Je bent ook aangemeld voor de nieuwsbrief. Afmelden kan altijd via de link onderaan elke nieuwsbrief.",
    questions: "Vragen over het boek of over je training? Beantwoord gewoon deze mail.",
    sign: "Sportieve groet,<br>Willem Luijckx – TopFit Running",
    footer: "Je ontvangt deze eenmalige mail omdat je op topfitrunning.com de gratis hoofdstukken van het TopFit Running Boek hebt aangevraagd.",
  },
  en: {
    subject: "Your free chapters from the TopFit Running Book",
    hi: (name: string) => `Hi ${name || "there"},`,
    intro: "Thank you for your interest in Willem Luijckx’s book. Below you’ll find the introduction and the first three chapters (in Dutch). Enjoy reading!",
    button: "Download the free chapters (PDF)",
    planTitle: "The full book and a tailored plan",
    upsell: "You receive the full book (130 pages) with every purchase. The easiest start is a personal 12-week running plan for €19, tailored to your distance, level and goal.",
    upsellLink: "Explore the €19 plan",
    moreTitle: "More personal help from Willem",
    analysis: "<strong>Video running analysis – €100.</strong> Send 1 minute of video from the front and 1 minute from the side. Willem analyses your technique and sends you a personal video with explanation and drills.",
    analysisLink: "More about the running analysis",
    zoom: "<strong>Personal Zoom Check – €40.</strong> 30 minutes one-to-one about your pace, progression, technique or recovery.",
    zoomLink: "Book a Zoom Check",
    allLink: "See all offers (including training, clinics and talks)",
    newsletterTitle: "Tips from Willem in your inbox?",
    newsletterInvite: "You haven’t joined the newsletter yet. Willem shares training tips, new blog posts and clinic dates. You can sign up at the bottom of every page:",
    newsletterLink: "Join the newsletter",
    newsletterDone: "You have also joined the newsletter. You can unsubscribe at any time via the link at the bottom of every newsletter.",
    questions: "Questions about the book or your training? Just reply to this email.",
    sign: "Best regards,<br>Willem Luijckx – TopFit Running",
    footer: "You are receiving this one-time email because you requested the free chapters of the TopFit Running Book on topfitrunning.com.",
  },
  he: {
    subject: "הפרקים החינמיים שלכם מספר TopFit Running",
    hi: (name: string) => `שלום ${name},`,
    intro: "תודה על ההתעניינות בספר של וילם לויצקס. הנה המבוא ושלושת הפרקים הראשונים (בהולנדית). קריאה מהנה!",
    button: "הורדת הפרקים החינמיים (PDF)",
    planTitle: "הספר המלא ותוכנית מותאמת אישית",
    upsell: "את הספר המלא (130 עמודים) מקבלים עם כל רכישה. הדרך הקלה להתחיל היא תוכנית ריצה אישית ל־12 שבועות ב־€19, מותאמת למרחק, לרמה ולמטרה שלכם.",
    upsellLink: "לתוכנית ב־€19",
    moreTitle: "עוד ליווי אישי מווילם",
    analysis: "<strong>ניתוח ריצה בווידאו – €100.</strong> שלחו דקה של וידאו מלפנים ודקה מהצד. וילם ינתח את הטכניקה שלכם וישלח סרטון אישי עם הסברים ותרגילים.",
    analysisLink: "עוד על ניתוח הריצה",
    zoom: "<strong>פגישת Zoom אישית – €40.</strong> 30 דקות אישיות על קצב, בניית אימון, טכניקה או התאוששות.",
    zoomLink: "לתיאום פגישת Zoom",
    allLink: "לכל ההצעות (כולל אימונים, סדנאות והרצאות)",
    newsletterTitle: "טיפים מווילם בתיבת הדואר?",
    newsletterInvite: "עדיין לא נרשמתם לניוזלטר. וילם משתף בו טיפים לאימון, פוסטים חדשים ומועדי סדנאות. אפשר להירשם בתחתית כל עמוד:",
    newsletterLink: "להרשמה לניוזלטר",
    newsletterDone: "נרשמתם גם לניוזלטר. אפשר לבטל בכל עת דרך הקישור בתחתית כל ניוזלטר.",
    questions: "שאלות על הספר או על האימונים? פשוט השיבו למייל הזה.",
    sign: "בברכה,<br>וילם לויצקס – TopFit Running",
    footer: "קיבלתם מייל חד־פעמי זה כי ביקשתם באתר topfitrunning.com את הפרקים החינמיים מספר TopFit Running.",
  },
};

const heading = (text: string) => `<h3 style="margin:28px 0 8px;font-size:17px;color:#0f172a">${text}</h3>`;
const link = (href: string, text: string) => `<a href="${escapeHtml(href)}" style="color:#1d4ed8;font-weight:600">${text}</a>`;
const stripTags = (html: string) => html.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "");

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
  const offers = `${siteUrl}/${locale}/${locale === "nl" ? "aanbod" : "offers"}`;
  const schemaUrl = `${offers}/schema`;
  const analysisUrl = `${offers}/loopanalyse`;
  const zoomUrl = `${offers}/zoom`;
  const newsletterUrl = `${siteUrl}/${locale}#nieuwsbrief`;
  const c = copy[locale];

  // Newsletter: already opted in -> confirm; otherwise invite (consent is only given via the site form).
  const newsletterHtml = newsletter
    ? `<p style="color:#475569">${c.newsletterDone}</p>`
    : `${heading(c.newsletterTitle)}<p>${c.newsletterInvite}</p><p>${link(newsletterUrl, c.newsletterLink)}</p>`;
  const newsletterText = newsletter ? c.newsletterDone : `${c.newsletterTitle}\n${c.newsletterInvite}\n${newsletterUrl}`;

  const html = `<div${locale === "he" ? ' dir="rtl"' : ""} style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b;max-width:600px">
<p>${escapeHtml(c.hi(name))}</p>
<p>${c.intro}</p>
<p><a href="${escapeHtml(previewUrl)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${c.button}</a></p>
${heading(c.planTitle)}<p>${c.upsell}</p><p>${link(schemaUrl, c.upsellLink)}</p>
${heading(c.moreTitle)}
<p>${c.analysis}<br>${link(analysisUrl, c.analysisLink)}</p>
<p>${c.zoom}<br>${link(zoomUrl, c.zoomLink)}</p>
<p>${link(offers, c.allLink)}</p>
${newsletterHtml}
<p style="margin-top:28px">${c.questions}</p>
<p>${c.sign}</p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 12px">
<p style="font-size:12px;color:#64748b">${c.footer}</p>
</div>`;
  const text = [
    c.hi(name), "", c.intro, previewUrl, "",
    c.planTitle, c.upsell, schemaUrl, "",
    c.moreTitle, stripTags(c.analysis), analysisUrl, "", stripTags(c.zoom), zoomUrl, "", `${c.allLink}: ${offers}`, "",
    newsletterText, "", c.questions, "", stripTags(c.sign), "", "--", c.footer,
  ].join("\n");

  const mail = await sendBrevoEmail(env as Record<string, string>, {
    to: [{ email, name: name || undefined }],
    replyTo: { email: String((env as Record<string, unknown>).BREVO_REPLY_TO_EMAIL ?? "info@topfitrunning.com"), name: "TopFit Running" },
    subject: c.subject,
    htmlContent: html,
    textContent: text,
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
