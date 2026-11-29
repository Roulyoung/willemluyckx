import { ArrowUpRight, CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/localeRoutes";

type Props = { locale: Locale; variant?: "card" | "inline"; className?: string };

// One shared teaser so every page links to the same example plan with the same copy.
const ExamplePlanTeaser = ({ locale, variant = "card", className = "" }: Props) => {
  const he = locale === "he";
  const nl = locale === "nl";
  const t = (nlText: string, enText: string, heText: string) => (he ? heText : nl ? nlText : enText);
  const href = localizedPath(locale, "voorbeeldschema");
  const label = t("Bekijk het voorbeeldschema", "View the example plan (Dutch)", "לתוכנית לדוגמה (בהולנדית)");

  if (variant === "inline") {
    return (
      <Link to={href} className={`inline-flex items-center gap-2 font-semibold text-blue-700 underline-offset-4 hover:underline ${className}`}>
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
        {label}
      </Link>
    );
  }

  return (
    <div className={`flex flex-col gap-5 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between md:p-8 ${className}`}>
      <div className="flex gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1.5">
          <h3 className="text-xl font-black text-slate-950">{t("Benieuwd hoe een schema eruitziet?", "Curious what a plan looks like?", "רוצים לראות איך נראית תוכנית?")}</h3>
          <p className="max-w-2xl leading-7 text-slate-600">
            {t(
              "Bekijk een voorbeeld van 12 weken: drie blokken, drie trainingen per week, met per training precies wat je doet.",
              "See a 12-week example: three blocks, three sessions a week, with exactly what each session involves.",
              "צפו בדוגמה ל־12 שבועות: שלושה שלבים, שלושה אימונים בשבוע, עם פירוט מדויק לכל אימון.",
            )}
          </p>
        </div>
      </div>
      <Button asChild variant="heroOutline" className="h-auto min-h-12 shrink-0 whitespace-normal">
        <Link to={href}>
          {label}
          <ArrowUpRight className="ml-2 h-4 w-4 shrink-0" />
        </Link>
      </Button>
    </div>
  );
};

export default ExamplePlanTeaser;
