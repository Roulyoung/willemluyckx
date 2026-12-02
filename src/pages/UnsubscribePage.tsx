import { useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";

// Newsletter unsubscribe. A mailing links here with ?email=... so it is one click to confirm.
export const UnsubscribePage = ({ locale }: { locale: Locale }) => {
  const he = locale === "he";
  const nl = locale === "nl";
  const t = (nlText: string, enText: string, heText: string) => (he ? heText : nl ? nlText : enText);
  const params = new URLSearchParams(useLocation().search);
  const [email, setEmail] = useState(params.get("email")?.trim() ?? "");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "done" | "error">("idle");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "pending") return;
    setStatus("pending");
    try {
      const response = await fetch("/api/newsletter-unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale, website }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("Unsubscribe failed");
      setStatus("done");
    } catch {
      setStatus("error");
    }
  };

  return (
    <section dir={he ? "rtl" : "ltr"} className="mx-auto max-w-xl px-5 py-16 md:px-8">
      <h1 className="text-3xl font-black text-slate-950 md:text-4xl">{t("Afmelden voor de nieuwsbrief", "Unsubscribe from the newsletter", "הסרה מהעלון")}</h1>
      {status === "done" ? (
        <p role="status" className="mt-6 text-lg leading-8 text-emerald-800">
          {t("Je bent afgemeld. Je ontvangt geen nieuwsbrieven meer van TopFit Running. Bestellingen en afspraken lopen gewoon door.", "You have been unsubscribed. You will no longer receive newsletters from TopFit Running. Orders and appointments are not affected.", "הוסרתם מהרשימה. לא תקבלו עוד עלונים מ־TopFit Running. הזמנות ופגישות אינן מושפעות.")}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <p className="text-lg leading-8 text-slate-600">{t("Bevestig je e-mailadres om je af te melden.", "Confirm your email address to unsubscribe.", "אשרו את כתובת הדוא״ל כדי להסיר את עצמכם.")}</p>
          <div>
            <label htmlFor="unsubscribe-email" className="text-sm font-semibold text-slate-700">{t("E-mailadres", "Email address", "כתובת דוא״ל")}</label>
            <input id="unsubscribe-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-950 focus:outline-blue-600" />
          </div>
          <div className="hidden" aria-hidden="true"><label htmlFor="unsubscribe-website">Website</label><input id="unsubscribe-website" value={website} onChange={event => setWebsite(event.target.value)} tabIndex={-1} autoComplete="off" /></div>
          <Button type="submit" variant="hero" disabled={status === "pending"}>{status === "pending" ? t("Bezig…", "Working…", "רגע...") : t("Afmelden", "Unsubscribe", "הסרה")}</Button>
          {status === "error" ? (
            <p role="alert" className="text-sm text-red-700">
              {t("Afmelden lukte niet. Probeer het opnieuw of mail naar ", "Unsubscribing failed. Please try again or email ", "ההסרה נכשלה. נסו שוב או כתבו אל ")}
              <a className="underline" href="mailto:info@topfitrunning.com?subject=Nieuwsbrief%20afmelden">info@topfitrunning.com</a>.
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
};
