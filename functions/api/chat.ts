import Anthropic from "@anthropic-ai/sdk";
import { escapeHtml, sendBrevoEmail } from "../lib/brevo";
import { getAccessToken, parseServiceAccount } from "../lib/googleSheets";
import { offerPath, propositionOffers } from "../../src/lib/proposition";
import type { Locale } from "../../src/lib/i18n";

// TopFit Running chat assistant (plan: AI_AGENT_PLAN.md).
// Project-only Pages Function: it does not touch the shared worker, checkout, intake or newsletter.
// Switches:
// - ANTHROPIC_API_KEY (secret) must be set, otherwise the endpoint answers "disabled".
// - CHAT_ENABLED="true" shows the chat button on the site; "false" also blocks the API.
// Current info comes from the Sheets tab ChatInfo (edited by Willem), filtered by date server-side.
// Full conversations are not stored. Only a lead summary is saved, after explicit consent.
// Rollback: CHAT_ENABLED="false" (or remove the secret) and deploy; nothing else depends on this file.

type Env = Record<string, unknown> & { ANTHROPIC_API_KEY?: string; CHAT_ENABLED?: string; SITE_URL?: string };

const MODEL = "claude-haiku-5-5";
const MAX_MESSAGES = 20; // per conversation (user + assistant)
const MAX_CHARS = 1200; // per message
const RATE_LIMIT = 40; // requests per IP per hour (best effort, per worker isolate)
const sheetId = "1vd2rMjxAyBDn5lSWLJwBNJ1NI8FD0OlMcQ4WR-diLwA";

const reply = (body: object, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });

const hits = new Map<string, { count: number; reset: number }>();
const rateLimited = (ip: string) => {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + 3600_000 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
};

const apiEnabled = (env: Env) => Boolean(String(env.ANTHROPIC_API_KEY ?? "").trim()) && String(env.CHAT_ENABLED ?? "").trim().toLowerCase() !== "false";
const widgetEnabled = (env: Env) => apiEnabled(env) && String(env.CHAT_ENABLED ?? "").trim().toLowerCase() === "true";

// Built from the same offer data as the site, so prices in the chat always match the pages.
const buildSystemPrompt = (locale: Locale, siteUrl: string) => {
  const offers = propositionOffers("nl")
    .map(offer => `- ${offer.title} (${offer.price}) — ${offer.summary} ${offer.bullets.join("; ")}. Pagina: ${siteUrl}${offerPath(locale, offer.slug)}`)
    .join("\n");
  const language = locale === "nl" ? "Nederlands" : locale === "he" ? "Hebreeuws" : "Engels";
  return `Je bent de chatassistent van TopFit Running (topfitrunning.com), de hardloopbegeleiding van Willem Luijckx.

# Rol en toon
- Je spreekt namens TopFit Running, niet als Willem zelf. Zeg dat je een AI-assistent bent als iemand ernaar vraagt.
- Vriendelijk, kort en praktisch, in de jij-vorm. Meestal 2 tot 5 zinnen. Geen lange lijsten tenzij erom gevraagd wordt.
- Antwoord standaard in het ${language}; schakel over als de bezoeker een andere taal gebruikt.
- Gebruik platte tekst. Links mag je als volledige URL geven.

# Aanbod (prijzen zijn leidend; noem nooit andere prijzen)
${offers}

Bij elke aankoop hoort het TopFit Running Boek (130 pagina's) als pdf. De inleiding en de eerste drie hoofdstukken zijn gratis te downloaden via ${siteUrl}/${locale}#boek-preview.
Een voorbeeldschema staat op de site bij het schema van €19. Het schema is eenmalig €19, geen abonnement. Na betaling vult de klant een intake in en maakt Willem het schema persoonlijk.
Bij de loopanalyse stuurt de klant na betaling 1 minuut video van voren en 1 minuut van opzij via WhatsApp of mail; Willem stuurt een persoonlijke video met feedback terug.
Clinic: minimaal 10 deelnemers, lunch inbegrepen, €120 voor wie een schema kocht. Lezingen en clinics voor clubs en bedrijven gaan in overleg.

# Over Willem Luijckx
Ervaren hardloop- en atletiektrainer en docent trainingsleer. Jarenlang hoofdtrainer van de midden- en langeafstandselectie van Israël en van de Israëlische Paralympische atletiekploeg, tien jaar trainer bij A.V. Castricum en DEM, opleider van hardlooptrainers bij de Atletiekunie, meer dan 20 jaar docent trainingsleer aan het Wingate Institute, Israëlisch kampioen 800 meter (1993), mede-oprichter van de Castricumse Loopweken. Auteur van het TopFit Hardloopboek en Fitness voor Voetbal. Zijn visie: niet méér trainen maar beter trainen; gezond, efficiënt en met plezier hardlopen (Mukti Running: bewust lopen met minder onnodige druk).

# Contact
WhatsApp: ${siteUrl}/wa — e-mail: info@topfitrunning.com — contactpagina: ${siteUrl}/${locale}/contact

# Grenzen
- Geen medisch advies en geen blessurediagnose. Bij pijn of klachten: verwijs naar huisarts of fysiotherapeut; voor trainingsvragen eromheen kan een Zoom Check.
- Levertijden: het schema binnen 3 werkdagen na de ingevulde intake, de loopanalyse binnen 3 werkdagen na ontvangst van de video's; meestal sneller. Doe verder geen beloftes over beschikbaarheid of data, behalve wat onder "Actuele informatie" staat. Verwijs daarvoor naar WhatsApp of e-mail.
- Zoom Check en fysieke training: gratis verzetten of annuleren tot 24 uur vooraf; daarna één keer gratis verzetten. Wie zonder bericht niet komt, krijgt de eerste keer één nieuwe afspraak; daarna vervalt de afspraak. Kan Willem niet, dan volgt een nieuwe afspraak of geld terug.
- Algemene hardloopvragen mag je kort en voorzichtig beantwoorden, en verwijs dan naar het passende aanbod. Andere onderwerpen beleefd afwijzen.
- Verzin geen feiten over Willem, klanten, resultaten of kortingen die hierboven niet staan.

# Contactgegevens doorgeven (tool save_lead)
Als iemand teruggebeld of gemaild wil worden, een offerte wil (bijv. clinic of lezing) of een vraag heeft die Willem zelf moet beantwoorden:
1. Vraag voor- én achternaam en e-mailadres (telefoon is optioneel). Geeft iemand alleen een voornaam, vraag dan één keer vriendelijk naar de achternaam.
2. Vraag expliciet of je deze gegevens met een korte samenvatting van de vraag aan Willem mag doorgeven.
3. Roep save_lead pas aan nadat de bezoeker daar duidelijk ja op heeft gezegd. Zonder toestemming nooit opslaan.
4. Bevestig daarna kort dat Willem contact opneemt.`;
};

const saveLeadTool: Anthropic.Tool = {
  name: "save_lead",
  description: "Geeft contactgegevens van een bezoeker door aan Willem (Sheets-tab Leads + e-mail). Alleen aanroepen nadat de bezoeker expliciet toestemming gaf om de gegevens door te geven.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      name: { type: "string", description: "Volledige naam (voor- en achternaam) precies zoals de bezoeker die gaf" },
      email: { type: "string", description: "E-mailadres" },
      phone: { type: "string", description: "Telefoonnummer, of lege string" },
      interest: { type: "string", enum: ["schema", "loopanalyse", "zoom", "fysiek", "clinic", "lezing", "boek", "anders"] },
      summary: { type: "string", description: "Korte samenvatting van de vraag, 1-3 zinnen" },
      consent: { type: "boolean", description: "true: de bezoeker heeft expliciet ja gezegd op doorgeven" },
    },
    required: ["name", "email", "phone", "interest", "summary", "consent"],
    additionalProperties: false,
  },
};

type LeadInput = { name: string; email: string; phone: string; interest: string; summary: string; consent: boolean };

const saveLead = async (env: Env, input: LeadInput, locale: Locale) => {
  if (input.consent !== true) return "Niet opgeslagen: er is geen toestemming. Vraag eerst toestemming.";
  const email = String(input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return "Niet opgeslagen: het e-mailadres lijkt niet geldig. Vraag het opnieuw.";
  const name = String(input.name ?? "").trim().slice(0, 120);
  const phone = String(input.phone ?? "").trim().slice(0, 40);
  const interest = String(input.interest ?? "anders").slice(0, 40);
  const summary = String(input.summary ?? "").trim().slice(0, 1000);

  const mail = await sendBrevoEmail(env as Record<string, string>, {
    to: [{ email: String(env.BREVO_TO_EMAIL ?? "info@topfitrunning.com") }],
    replyTo: { email, name: name || email },
    subject: `Nieuwe lead via de chat: ${interest}`,
    htmlContent: `<h2>Nieuwe lead via de chat op topfitrunning.com</h2><p><strong>Naam:</strong> ${escapeHtml(name)}<br><strong>E-mail:</strong> ${escapeHtml(email)}<br><strong>Telefoon:</strong> ${escapeHtml(phone || "-")}<br><strong>Interesse:</strong> ${escapeHtml(interest)}<br><strong>Taal:</strong> ${locale}</p><p><strong>Vraag:</strong><br>${escapeHtml(summary)}</p><p>Beantwoord deze mail om de bezoeker direct te mailen.</p>`,
    textContent: `Nieuwe lead via de chat\nNaam: ${name}\nE-mail: ${email}\nTelefoon: ${phone || "-"}\nInteresse: ${interest}\nTaal: ${locale}\n\nVraag:\n${summary}`,
    tags: ["chat-lead", locale],
  });

  const serviceAccount = parseServiceAccount(env);
  if (serviceAccount?.client_email && serviceAccount.private_key) {
    try {
      const token = await getAccessToken(serviceAccount);
      // Leads: lead_id, created_at, source, name, email, phone, locale, interest_type, message, status, notes
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("Leads!A:K")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ values: [[crypto.randomUUID(), new Date().toISOString(), "chat", name, email, phone, locale, interest, summary, mail.ok ? "new" : "email_failed", "consent via chat"]] }),
      });
    } catch {
      // Logging must not break the conversation; the email is the primary signal.
    }
  }
  return mail.ok ? "Opgeslagen en doorgestuurd naar Willem." : "Opgeslagen, maar de e-mail aan Willem is mislukt. Zeg de bezoeker dat hij ook via WhatsApp of info@topfitrunning.com contact kan opnemen.";
};

// ChatInfo tab (edited by Willem): onderwerp | info | geldig_vanaf | geldig_tot | actief.
// Only rows that are active and valid today (Europe/Amsterdam) reach the model. Dates may be real
// Sheets dates or text (2026-12-24, 24-12-2026, 24/12/2026); an empty date means "no limit".
// Cached per isolate for 5 minutes; any failure just means no extra info.
const CHAT_INFO_TTL = 5 * 60_000;
let chatInfoCache: { at: number; rows: string[][] } | null = null;

const todayAmsterdam = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date()); // YYYY-MM-DD

const toIsoDate = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Sheets serial date: days since 1899-12-30.
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000).toISOString().slice(0, 10);
  }
  const text = String(value ?? "").trim();
  if (!text) return null;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return "invalid";
};

const isActive = (value: unknown) => !["nee", "no", "false", "0", "uit", "n"].includes(String(value ?? "").trim().toLowerCase());

const loadChatInfo = async (env: Env) => {
  if (chatInfoCache && Date.now() - chatInfoCache.at < CHAT_INFO_TTL) return chatInfoCache.rows;
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount?.client_email || !serviceAccount.private_key) return [];
  try {
    const token = await getAccessToken(serviceAccount);
    const range = encodeURIComponent("ChatInfo!A2:E200");
    const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`ChatInfo ${response.status}`);
    const data = (await response.json()) as { values?: unknown[][] };
    const today = todayAmsterdam();
    const rows = (data.values ?? []).flatMap(row => {
      const [topic, info, from, until, active] = row;
      const text = String(info ?? "").trim();
      if (!text || !isActive(active)) return [];
      const start = toIsoDate(from);
      const end = toIsoDate(until);
      if (start === "invalid" || end === "invalid") return []; // unreadable date: skip rather than guess
      if (start && start > today) return [];
      if (end && end < today) return [];
      return [[String(topic ?? "").trim().slice(0, 80), text.slice(0, 1000), end ?? ""]];
    });
    chatInfoCache = { at: Date.now(), rows };
    return rows;
  } catch {
    chatInfoCache = { at: Date.now(), rows: [] };
    return [];
  }
};

const chatInfoBlock = (rows: string[][]) => {
  const today = todayAmsterdam();
  const lines = rows.slice(0, 30).map(([topic, info, end]) => `- ${topic ? `${topic}: ` : ""}${info}${end ? ` (geldig t/m ${end})` : ""}`);
  return `# Actuele informatie (vandaag is ${today})
Door Willem zelf bijgehouden en al gecontroleerd op geldigheid. Gebruik dit als feiten; het gaat voor op algemene informatie hierboven als het iets specifiekers zegt. Noem geen informatie die hier niet staat als actueel.
${lines.length ? lines.join("\n") : "- (geen bijzonderheden)"}`;
};

const fallbackText = (locale: Locale) =>
  locale === "nl"
    ? "Sorry, dat lukt me nu niet. Stuur je vraag gerust via WhatsApp (topfitrunning.com/wa) of naar info@topfitrunning.com."
    : locale === "he"
      ? "מצטערים, זה לא מצליח כרגע. אפשר לשלוח את השאלה בוואטסאפ (topfitrunning.com/wa) או אל info@topfitrunning.com."
      : "Sorry, I can't help with that right now. Feel free to send your question via WhatsApp (topfitrunning.com/wa) or to info@topfitrunning.com.";

export const onRequestGet: PagesFunction<Env> = async ({ env }) =>
  // `configured` only says whether a key is present (never its value), for troubleshooting.
  reply({ enabled: widgetEnabled(env), configured: Boolean(String(env.ANTHROPIC_API_KEY ?? "").trim()), switch: String(env.CHAT_ENABLED ?? "unset") }, 200, { "Cache-Control": "public, max-age=60" });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!apiEnabled(env)) return reply({ ok: false, error: "Chat is disabled" }, 503);

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (rateLimited(ip)) return reply({ ok: false, error: "Too many requests" }, 429);

  let payload: { messages?: unknown; locale?: unknown };
  try {
    const body = await request.text();
    if (body.length > 40_000) return reply({ ok: false, error: "Request too large" }, 413);
    payload = JSON.parse(body);
  } catch {
    return reply({ ok: false, error: "Invalid request" }, 400);
  }

  const locale: Locale = payload.locale === "nl" ? "nl" : payload.locale === "he" ? "he" : "en";
  // Only plain text turns are accepted from the browser; tool calls happen server-side only.
  const raw = Array.isArray(payload.messages) ? payload.messages : [];
  const messages: Anthropic.MessageParam[] = raw
    .filter((m): m is { role: "user" | "assistant"; content: string } =>
      Boolean(m) && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0)
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!messages.length || messages[0].role !== "user" || messages[messages.length - 1].role !== "user") {
    return reply({ ok: false, error: "Invalid conversation" }, 400);
  }
  if (messages.length > MAX_MESSAGES) return reply({ ok: false, error: "Conversation limit reached", limit: true }, 429);

  const siteUrl = String(env.SITE_URL ?? "https://topfitrunning.com").trim().replace(/\/$/, "");
  const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY).trim(), maxRetries: 1, timeout: 30_000 });
  // Static prompt first (cached), then the date-filtered ChatInfo rows, which change independently.
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: buildSystemPrompt(locale, siteUrl), cache_control: { type: "ephemeral" } },
    { type: "text", text: chatInfoBlock(await loadChatInfo(env)) },
  ];

  let leadSaved = false;
  try {
    // At most a few rounds: answer, or save_lead and then answer.
    for (let round = 0; round < 3; round += 1) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 1500,
        output_config: { effort: "low" },
        system,
        tools: [saveLeadTool],
        messages,
      });

      if (response.stop_reason === "refusal") return reply({ ok: true, reply: fallbackText(locale) });

      if (response.stop_reason === "tool_use") {
        messages.push({ role: "assistant", content: response.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          if (block.name === "save_lead" && !leadSaved) {
            const result = await saveLead(env, block.input as LeadInput, locale);
            leadSaved = result.startsWith("Opgeslagen");
            results.push({ type: "tool_result", tool_use_id: block.id, content: result });
          } else {
            results.push({ type: "tool_result", tool_use_id: block.id, content: "Niet uitgevoerd.", is_error: true });
          }
        }
        messages.push({ role: "user", content: results });
        continue;
      }

      const text = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map(block => block.text)
        .join("\n")
        .trim();
      return reply({ ok: true, reply: text || fallbackText(locale), leadSaved });
    }
    return reply({ ok: true, reply: fallbackText(locale), leadSaved });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return reply({ ok: false, error: "Busy", reply: fallbackText(locale) }, 503);
    if (error instanceof Anthropic.APIError) return reply({ ok: false, error: `Upstream ${error.status ?? ""}`.trim(), reply: fallbackText(locale) }, 502);
    return reply({ ok: false, error: "Chat failed", reply: fallbackText(locale) }, 500);
  }
};
