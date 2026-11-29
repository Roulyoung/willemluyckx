import { CalendarDays, Check, Eye } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import portraitImage from "@/assets/topfit/photos/willem-portrait.jpg";
import type { Locale } from "@/lib/i18n";
import { offerPath } from "@/lib/proposition";
import { localizedPath } from "@/lib/localeRoutes";

// Draft articles shared with the client for review before publication.
// Served under /:locale/preview/:slug, never linked from the site, and marked
// noindex both via <meta name="robots"> (LocalePage.tsx) and an X-Robots-Tag
// header (public/_headers). To publish: move the content into the blog.

const PreviewBanner = () => (
  <div className="mx-auto mt-6 flex max-w-5xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-900">
    <Eye className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    <p><strong>Preview, nog niet gepubliceerd.</strong> Deze pagina is alleen bedoeld om te bekijken en staat niet in de blog of in Google. Datum en details volgen zodra ze bevestigd zijn.</p>
  </div>
);

const LectureVwsArticle = ({ locale }: { locale: Locale }) => {
  const themes = [
    "Verantwoord opbouwen: de balans tussen belasting en belastbaarheid",
    "Looptechniek en blessurepreventie, zodat meer mensen blijven lopen in plaats van afhaken",
    "Mukti Running: hardlopen met plezier, ontspanning en aandacht voor gezondheid",
    "Lessen uit ruim 40 jaar topsport, para-atletiek en het opleiden van trainers",
  ];
  return (
    <>
      <PreviewBanner />
      <article className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-700">Aankondiging · Lezing</p>
            <h1 className="text-4xl font-black text-slate-950 md:text-5xl">Willem Luijckx spreekt bij het Ministerie van Volksgezondheid, Welzijn en Sport</h1>
            <p className="text-lg leading-8 text-slate-600">
              Binnenkort geeft Willem Luijckx een lezing bij het ministerie van VWS. Hij deelt daar zijn visie op gezond, verantwoord en plezierig hardlopen, gebaseerd op ruim 40 jaar ervaring als trainer, opleider en docent in Nederland en Israël.
            </p>
            <p className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              Datum volgt binnenkort
            </p>
          </div>
          <img src={portraitImage} alt="Willem Luijckx" className="h-[24rem] w-full rounded-3xl object-cover object-center shadow-xl" />
        </div>

        <div className="mt-12 space-y-6">
          <Card>
            <CardContent className="space-y-4 p-6 md:p-8">
              <h2 className="text-2xl font-black md:text-3xl">Waarom dit onderwerp ertoe doet</h2>
              <p className="leading-8 text-slate-600">
                Hardlopen is een van de meest toegankelijke manieren om te bewegen: je hebt weinig nodig en je kunt overal beginnen. Toch haken veel beginnende lopers af, vaak door blessures of een te snelle opbouw. Willems uitgangspunt is daarom eenvoudig: niet méér trainen, maar beter trainen.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-4 p-6 md:p-8">
              <h2 className="text-2xl font-black md:text-3xl">Wat Willem meeneemt</h2>
              <ul className="space-y-3">
                {themes.map((theme) => (
                  <li key={theme} className="flex gap-3 leading-7 text-slate-700">
                    <Check className="mt-1 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
                    {theme}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card className="border-blue-100 bg-blue-50">
            <CardContent className="space-y-4 p-6 md:p-8">
              <h2 className="text-2xl font-black md:text-3xl">Ook een lezing voor jouw organisatie?</h2>
              <p className="leading-8 text-slate-700">
                Willem geeft lezingen voor atletiekclubs, loopgroepen, trainers, organisaties en bedrijven: praktisch, inspirerend en afgestemd op het publiek.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="hero" asChild><Link to={offerPath(locale, "lezing")}>Bekijk de lezingen</Link></Button>
                <Button variant="heroOutline" asChild><Link to={localizedPath(locale, "over-willem")}>Meer over Willem</Link></Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </article>
    </>
  );
};

const previews: Record<string, (props: { locale: Locale }) => JSX.Element> = {
  "lezing-ministerie-vws": LectureVwsArticle,
};

export const PreviewArticlePage = ({ locale, slug }: { locale: Locale; slug?: string }) => {
  const Article = slug ? previews[slug] : undefined;
  if (!Article) return <Navigate to={`/${locale}`} replace />;
  return <Article locale={locale} />;
};
