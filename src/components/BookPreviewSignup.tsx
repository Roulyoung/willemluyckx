import { useId, useState, type FormEvent } from "react";
import { BookOpen, Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { newsletterConsentText, newsletterConsentVersion } from "@/lib/newsletterConsent";
import bookCover from "@/assets/topfit-book-cover.jpg";

// Lead magnet: free introduction + chapters 1-3 of the TopFit Running Book in exchange
// for an email address. Newsletter consent is a separate, optional checkbox.
export const BookPreviewSignup = ({ locale, className = "" }: { locale: Locale; className?: string }) => {
  const id = useId();
  const nl = locale === "nl";
  const he = locale === "he";
  const t = (nlText: string, enText: string, heText: string) => (he ? heText : nl ? nlText : enText);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [newsletter, setNewsletter] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "success" | "error">("idle");
  const [downloadUrl, setDownloadUrl] = useState("");

  const chapters = [
    t("Inleiding: hoe de hardloopsport groot werd", "Introduction: how running became big", "מבוא: איך ספורט הריצה צמח"),
    t("Hoofdstuk 1: zomaar een verhaal over Gunda", "Chapter 1: a story about Gunda", "פרק 1: סיפור על גונדה"),
    t("Hoofdstuk 2: 7 goede redenen om te gaan hardlopen", "Chapter 2: 7 good reasons to start running", "פרק 2: 7 סיבות טובות להתחיל לרוץ"),
    t("Hoofdstuk 3: hardlopen, de meest verguisde sport (en onterecht)", "Chapter 3: running, the most maligned sport (unfairly)", "פרק 3: ריצה, הספורט הכי מושמץ (שלא בצדק)"),
  ];

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "pending") return;
    setStatus("pending");
    try {
      const response = await fetch("/api/book-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, locale, newsletter, consentVersion: newsletterConsentVersion, website }),
      });
      const data = (await response.json()) as { ok?: boolean; downloadUrl?: string };
      if (!response.ok || !data.ok) throw new Error("failed");
      setDownloadUrl(data.downloadUrl ?? "");
      setStatus("success");
    } catch {
      setStatus("error");
    }
  };

  return (
    <section id="boek-preview" className={`mx-auto max-w-7xl px-5 py-12 md:px-8 ${className}`}>
      <div className="grid overflow-hidden rounded-[2rem] bg-slate-950 text-white shadow-[0_30px_80px_rgba(8,26,58,0.22)] lg:grid-cols-[0.8fr_1.2fr]">
        <div className="flex items-center justify-center bg-gradient-to-br from-blue-900/60 to-slate-950 p-8 md:p-12">
          <img src={bookCover} alt={t("Omslag van het TopFit Runningbook van Willem Luyckx", "Cover of Willem Luyckx's TopFit Runningbook", "כריכת הספר TopFit Runningbook של וילם לויצקס")} className="w-full max-w-[15rem] rounded-lg shadow-2xl shadow-black/50 md:max-w-[17rem]" loading="lazy" />
        </div>
        <div className="space-y-6 p-7 md:p-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            {t("Gratis preview", "Free preview", "תצוגה מקדימה חינם")}
          </div>
          <h2 className="text-3xl font-black md:text-4xl">{t("Lees gratis de eerste hoofdstukken van het boek van Willem", "Read the first chapters of Willem's book for free", "קראו בחינם את הפרקים הראשונים בספר של וילם")}</h2>
          <p className="leading-8 text-slate-300">{t("Laat je e-mailadres achter en ontvang direct de inleiding en de eerste drie hoofdstukken van het TopFit Runningbook.", "Leave your email address and get the introduction and first three chapters of the TopFit Runningbook (in Dutch) straight away.", "השאירו כתובת דוא״ל וקבלו מיד את המבוא ושלושת הפרקים הראשונים של הספר (בהולנדית).")}</p>
          <ul className="space-y-2">
            {chapters.map((chapter) => (
              <li key={chapter} className="flex gap-3 text-[15px] leading-7 text-slate-200">
                <Check className="mt-1 h-5 w-5 shrink-0 text-blue-300" aria-hidden="true" />
                {chapter}
              </li>
            ))}
          </ul>

          {status === "success" ? (
            <div role="status" className="space-y-4 rounded-2xl bg-emerald-500/15 p-5 text-emerald-100">
              <p className="font-semibold">{t("Gelukt! De link staat ook in je mailbox.", "Done! The link is in your inbox too.", "בוצע! הקישור נשלח גם לתיבת הדואר שלכם.")}</p>
              {downloadUrl ? (
                <Button variant="hero" asChild>
                  <a href={downloadUrl} download>
                    <Download className="mr-2 h-4 w-4" />
                    {t("Download de hoofdstukken (pdf)", "Download the chapters (PDF)", "הורדת הפרקים (PDF)")}
                  </a>
                </Button>
              ) : null}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${id}-name`} className="text-sm font-semibold text-slate-300">{t("Voornaam (optioneel)", "First name (optional)", "שם פרטי (לא חובה)")}</label>
                  <input id={`${id}-name`} type="text" autoComplete="given-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-white px-4 text-slate-950 focus:outline-blue-400" />
                </div>
                <div>
                  <label htmlFor={`${id}-email`} className="text-sm font-semibold text-slate-300">{t("E-mailadres", "Email address", "כתובת דוא״ל")}</label>
                  <input id={`${id}-email`} type="email" autoComplete="email" maxLength={254} required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-white px-4 text-slate-950 focus:outline-blue-400" />
                </div>
              </div>
              <div className="hidden" aria-hidden="true">
                <label htmlFor={`${id}-website`}>Website</label>
                <input id={`${id}-website`} value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" />
              </div>
              <label className="flex items-start gap-3 text-sm leading-6 text-slate-300">
                <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-blue-500" />
                <span>{newsletterConsentText(locale)} {t("(optioneel)", "(optional)", "(לא חובה)")}</span>
              </label>
              <Button type="submit" variant="hero" size="lg" className="h-auto min-h-12 whitespace-normal" disabled={status === "pending"}>
                {status === "pending" ? t("Even geduld…", "One moment…", "רגע...") : t("Stuur mij de gratis hoofdstukken", "Send me the free chapters", "שלחו לי את הפרקים")}
              </Button>
              {status === "error" && <p role="alert" className="text-sm text-rose-300">{t("Dat lukte niet. Probeer het opnieuw of mail info@topfitrunning.com.", "That did not work. Please try again or email info@topfitrunning.com.", "זה לא הצליח. נסו שוב או כתבו ל־info@topfitrunning.com.")}</p>}
              <p className="text-xs leading-6 text-slate-400">{t("We gebruiken je e-mailadres om je de hoofdstukken te sturen. Het volledige boek krijg je bij elke aankoop.", "We use your email address to send you the chapters. You get the full book with any purchase.", "נשתמש בכתובת כדי לשלוח את הפרקים. את הספר המלא מקבלים עם כל רכישה.")}</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

export default BookPreviewSignup;
