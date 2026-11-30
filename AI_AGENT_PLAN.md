# Plan: AI-assistent op topfitrunning.com

Status: gebouwd 2026-11-30 (`functions/api/chat.ts`, `src/components/chat/`), model `claude-haiku-5-5`, effort low. Knop zichtbaar alleen bij `CHAT_ENABLED="true"` + secret `ANTHROPIC_API_KEY`. API werkt zodra de secret er is, tenzij `CHAT_ENABLED="false"`. Rate limit is best effort (in-memory per isolate, 40/uur per IP); de harde grens is de maandlimiet in de Anthropic-workspace "TopFit Running".

## Wat hij doet

- Een chatknop rechtsonder op elke pagina (NL / EN / HE).
- Beantwoordt vragen over het aanbod: het €19-schema, de loopanalyse (€100), de Zoom Check, fysieke training, clinics en lezingen. Ook over het voorbeeldschema, het boek en wie Willem is.
- Verwijst door naar de juiste pagina of de checkout ("Bekijk de loopanalyse →").
- Verzamelt contactgegevens als iemand dat wil: naam, e-mail of telefoon, interesse en een korte samenvatting van de vraag. Die gaan naar de bestaande Sheets-tab `Leads` (bron `chat`), en Willem krijgt een e-mail via Brevo.

## Hoe het werkt

| Onderdeel | Keuze |
|---|---|
| Frontend | React-component `ChatWidget`, pas geladen bij de eerste klik (geen extra laadtijd voor de site) |
| Backend | Pages Function `functions/api/chat.ts` in dit project. **Niet** in de gedeelde worker, dus geen risico voor andere sites |
| Model | Claude Haiku (snel en goedkoop, ruim voldoende voor dit soort vragen) |
| Kennis | De system prompt wordt opgebouwd uit `src/lib/proposition.ts` (aanbod, prijzen, FAQ, over Willem). Prijzen in de chat lopen daardoor altijd gelijk met de site |
| Leads opslaan | Een tool `save_lead` die de assistent pas aanroept nadat de bezoeker toestemming geeft. Schrijft naar `Leads` en mailt naar info@ |

## Grenzen

- Geeft geen medisch advies en stelt geen blessurediagnose. Verwijst dan naar een arts of fysiotherapeut, of naar een Zoom Check.
- Doet geen beloftes over beschikbaarheid of data. Daarvoor verwijst hij naar contact of WhatsApp.
- Beantwoordt alleen vragen over hardlopen en TopFit Running.
- Begrenzing per bezoeker: maximaal ±20 berichten per gesprek, plus een limiet per IP-adres tegen misbruik.
- Volledige chatgesprekken worden niet opgeslagen. Alleen de lead-samenvatting wordt bewaard, met toestemming. De privacyverklaring krijgt een regel over de chat.
- Aan/uit-schakelaar: env var `CHAT_ENABLED`. Op `false` verdwijnt de knop direct, zonder nieuwe deploy van de code.

## Wat er nodig is

1. Een Anthropic API-sleutel (console.anthropic.com), met een maandlimiet ingesteld in de console.
2. Die sleutel als secret `ANTHROPIC_API_KEY` in Cloudflare Pages (project `willemluyckx`).
3. Akkoord op de toon. Voorstel: vriendelijk en kort, in de jij-vorm, namens TopFit Running en niet als "Willem zelf".

## Kosten (indicatie)

Een gesprek kost met Haiku naar verwachting een paar cent of minder. De exacte prijzen check ik bij het bouwen. Een maandlimiet in de Anthropic-console voorkomt verrassingen.

## Rollback

`CHAT_ENABLED=false` zetten, of het component `ChatWidget` uit de layout halen. De function `/api/chat` staat los van checkout, intake en nieuwsbrief.
