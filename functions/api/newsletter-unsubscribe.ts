import { getAccessToken, parseServiceAccount } from "../lib/googleSheets";

// Newsletter unsubscribe (page: /nl/afmelden, /en/unsubscribe, /he/unsubscribe).
// Marks every Newsletter row for the address as "unsubscribed" and appends a suppression row,
// so an export that keeps the latest row per address never mails someone who left.
// The answer never reveals whether an address was subscribed.
// Link for each mailing (Brevo): https://topfitrunning.com/nl/afmelden?email={{ contact.EMAIL }}

const sheetId = "1vd2rMjxAyBDn5lSWLJwBNJ1NI8FD0OlMcQ4WR-diLwA";
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
  return entry.count > 20;
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (rateLimited(request.headers.get("CF-Connecting-IP") ?? "unknown")) return reply({ ok: false, error: "Too many requests" }, 429);
  let payload: Record<string, unknown>;
  try {
    const body = await request.text();
    if (body.length > 2048) return reply({ ok: false, error: "Request too large" }, 413);
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply({ ok: false }, 400);
    payload = parsed as Record<string, unknown>;
  } catch { return reply({ ok: false, error: "Invalid request" }, 400); }
  if (payload.website) return reply({ ok: true });
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const locale = payload.locale === "nl" ? "nl" : payload.locale === "he" ? "he" : "en";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ ok: false, error: "Valid email required" }, 400);

  const serviceAccount = parseServiceAccount(env as Record<string, unknown>);
  if (!serviceAccount?.client_email || !serviceAccount.private_key) return reply({ ok: false, error: "Temporarily unavailable" }, 503);
  try {
    const token = await getAccessToken(serviceAccount);
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
    const call = async (path: string, init?: RequestInit) => {
      const response = await fetch(`${base}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
      if (!response.ok) throw new Error(`Sheets ${response.status}`);
      return response.json() as Promise<{ values?: unknown[][] }>;
    };
    // Newsletter: created_at, email, locale, consent_version, consent_text, source, status
    const column = await call(`/values/${encodeURIComponent("Newsletter!B:B")}`);
    const data = (column.values ?? [])
      .map((row, index) => ({ row: index + 1, email: String(row[0] ?? "").trim().toLowerCase() }))
      .filter(entry => entry.row > 1 && entry.email === email)
      .map(entry => ({ range: `Newsletter!G${entry.row}`, values: [["unsubscribed"]] }));
    if (data.length) {
      await call("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data }) });
    }
    await call(`/values/${encodeURIComponent("Newsletter!A:G")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: "POST",
      body: JSON.stringify({ values: [[new Date().toISOString(), email, locale, "", "", "unsubscribe-page", "unsubscribed"]] }),
    });
    return reply({ ok: true });
  } catch {
    return reply({ ok: false, error: "Temporarily unavailable" }, 503);
  }
};
