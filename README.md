# Styrk

Installérbar PWA for å sette opp øktplaner med øvelser og supersett, og logge gjennomføring av både **styrke- og kondisjonstrening** — med offline-støtte, sky-synkronisering, statistikk, CSV-eksport og full JSON sikkerhetskopi/import.

Implementerer idéen **Styrk** (tidligere IronLog) fra [`bjeil/notes`](https://github.com/bjeil/notes/blob/main/docs/ideas/styrk.md), bygget med samme tekniske stack og mønstre som [`bjeil/belast`](https://github.com/bjeil/belast).

## Funksjoner

- **Cardio som førsteklasses økt**: Logg cardioøkter direkte uten å opprette cardioøvelser først — med aktivitet (hurtigvalg + nylig brukte + fritekst), tid (min/timer), valgfri distanse (km), intensitet (1–10), vurdering og kommentar. Eldre cardioøkter og -øvelser støttes bakoverkompatibelt.
- **Øvelser (styrke)**: Lag og vedlikehold styrkeøvelser kategorisert etter base/isolasjon og kroppsdel, med søk, filtrering og oppsetts-/teknikknotat som vises direkte under logging. Sletting arkiverer øvelsen med bruksadvarsel slik at historikk og CSV bevarer navnet (`Navn (arkivert)`).
- **Planlagte økter (Økter)**: Sett opp gjenbrukbare økter med valgfri beskrivelse, øvelser, supersett (uten nøsting) og direkte **«Start økt»**-knapp på hvert kort.
- **Live logging (Logg)**:
  - **Per-sett logging** med egne rader for kg, reps og avkrysning (`✓`), forrige ytelse per sett som ghost placeholders (ett-trykks auto-fyll), fremdriftsteller (f.eks. `6/10 sett`), oppvarmingssett-markering (`O`) og `+ Legg til sett`.
  - **Automatisk mellomlagring & «Pågående økt»**: Kladden lagres kontinuerlig til IndexedDB og speiles synkront til `localStorage` ved `visibilitychange`/`pagehide`. Fanebytte minimerer økten til en flytende linje over bunnmenyen.
  - **Hviletimer**: Lettvekt nedtelling (`60/90/120/180s`, `-15s / +15s / Hopp over`) med valgfri auto-start når et sett krysses av.
  - **Gjenta økt & Oppdater øktplan?**: Gjenta tidligere økter fra Historikk med ett trykk, og velg om planbaserte økter med endrede øvelser skal oppdatere malen.
- **Statistikk**:
  - Periodefilter (7 dager, 30 dager, 90 dager, alt) og nøkkelkort inkl. nøyaktig totalvolum og cardiodistanse.
  - Ukentlig aktivitetsdiagram (siste 8 uker, styrke + cardio).
  - Utvikling per styrkeøvelse med veksling mellom **maks vekt** og **estimert 1RM (Epley)**, samt PR-merker.
  - Cardio per aktivitet (økter, tid, distanse, snitt intensitet).
  - Periodefiltrert trening per kroppsdel og sorterbar «Økter per øvelse».
  - **Klikkbar 30-dagerstabell** med filter for både styrkeøvelser og cardioaktiviteter.
- **Versjon og PWA-oppdatering**: Innloggingssiden og Innstillinger viser byggetidspunkt (norsk dato/klokkeslett) og kort commit-SHA. Service worker sjekker for oppdateringer når appen gjenopptas og viser et oppdateringsvarsel.
- **Offline-first & sikker synk**: Lagres lokalt i IndexedDB (Dexie) og synkes mot Supabase med **pull-før-push** last-write-wins, paginert inkrementell delta-sync, server-side LWW-trigger og offline-caching av fonter.
- **Eksport og import**: Semikolon-separert CSV (UTF-8 med BOM, inkl. `distanse_km` og `sett_detaljer`) samt eksport **og import** av full JSON-sikkerhetskopi.

## Teknisk stack

- React 18 + TypeScript + Vite 6
- Tailwind CSS 3 (CSS-variabler for mørk/lys modus inkl. `--app-on-strength`)
- `vite-plugin-pwa` (manifest + service worker + font runtime caching)
- Dexie 4 (IndexedDB) + `@supabase/supabase-js` v2
- `date-fns` 4 (`nb`-locale) + Recharts 2
- Vitest 2 + jsdom + `fake-indexeddb`

## Lokal utvikling og tester

```bash
npm install
npm run dev      # starter lokal dev-server
npm test         # kjører enhets- og komponenttester (Vitest)
npm run build    # type-sjekk (tsc -b) + produksjonsbygg
npm run icons    # regenererer PNG-ikoner fra public/icons/icon.svg
```

For å kjøre integrasjonstesten mot lokal Supabase (Docker, med `styrk` i exposed schemas og `supabase/schema.sql` kjørt):

```bash
TEST_SUPABASE_URL="http://127.0.0.1:54321" \
TEST_SUPABASE_ANON_KEY="<publishable/anon-key>" \
TEST_SUPABASE_SERVICE_ROLE_KEY="<service-role/secret-key>" \
npx vitest run --config /dev/null --environment jsdom tests/integration/supabase.int.test.ts
```

## Lokal modus vs. sky-modus

Appen leser `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` ved byggetid:

- **Lokal modus** (standard når variablene ikke er satt): Ingen innlogging, alle data lagres lokalt i nettleseren (IndexedDB).
- **Sky-modus** (når begge variablene er satt): Innlogging med brukernavn + passord (internt mappet til `<brukernavn>@styrk.app`) og automatisk synkronisering mot Supabase.

Se `.env.example` for lokal testing.

## Oppsett av Supabase (sky-modus)

> Styrk bruker det delte Supabase-prosjektet **sandbox** (samme prosjekt som `belast`), isolert i sitt eget Postgres-skjema `styrk`. Merk at Auth-innstillinger som **Confirm email** gjelder for hele prosjektet.

1. Opprett et nytt prosjekt på [supabase.com](https://supabase.com) (eller gjenbruk et eksisterende prosjekt med eget skjema).
2. Kjør hele [`supabase/schema.sql`](supabase/schema.sql) i **SQL Editor** (idempotent). Skriptet oppretter skjemaet `styrk` med tabeller, kompositte `(user_id, updated_at)`-indekser, LWW-trigger, strammere `anon`-grant og RLS-policyer.
3. Gå til **Project Settings → API → Exposed schemas** og legg til `styrk`.
4. Gå til **Authentication → Providers → Email** og slå av **Confirm email**.
5. Gå til **Authentication → Users → Add user** og opprett brukere (f.eks. Bjørn og Kristin):
   - Email: `<brukernavn>@styrk.app`
   - Password: sterkt passord
   - Kryss av for **Auto Confirm User**
   - (Valgfritt) Sett `display_name` i **User Metadata**.
6. I GitHub-repoet: **Settings → Secrets and variables → Actions → Variables** — legg til:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Kjør workflowen **Deploy til GitHub Pages** på nytt under Actions.

## Merk om Row Level Security (RLS)

Idénotatet i `bjeil/notes` nevnte at RLS ikke var nødvendig fordi øvelsene ikke er sensitive. I `supabase/schema.sql` er **RLS likevel aktivert** med eier-policyer (`user_id = (select auth.uid())`), fordi Supabase sin anon-nøkkel er offentlig i nettleseren og RLS er den eneste måten å sikre at hver bruker kun ser og endrer sine egne øvelser, øktplaner og logger.

## Kjente begrensninger

- Synkronisering bruker sist-skrevet-vinner (`updated_at`) per oppføring; samtidige redigeringer av ulike felt i samme økt på to enheter løses på radnivå.
- Delingsmenyen (share sheet) for CSV-/JSON-eksport og iOS PWA-oppdateringsvarsel kan kun verifiseres fullt ut på fysisk enhet.

## Deployment

Repoet deployer automatisk til GitHub Pages (`https://bjeil.github.io/styrk/`) ved push til `main` via `.github/workflows/deploy-pages.yml`.
