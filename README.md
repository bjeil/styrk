# Styrk

Installérbar PWA for å sette opp øktplaner med øvelser og supersett, og logge gjennomføring av både **styrke- og kondisjonstrening** — med offline-støtte, sky-synkronisering, statistikk og CSV-eksport.

Implementerer idéen **Styrk** (tidligere IronLog) fra [`bjeil/notes`](https://github.com/bjeil/notes/blob/main/docs/ideas/styrk.md), bygget med samme tekniske stack og mønstre som [`bjeil/belast`](https://github.com/bjeil/belast).

## Funksjoner

- **Øvelser**: Lag og vedlikehold øvelser kategorisert som **styrke** (baseøvelse eller isolasjonsøvelse + kroppsdel: bein, core, bryst, rygg, skuldre, armer) eller **cardio**, med søk og filtrering på type og kroppsdel. Se historikk og vekttrend per øvelse.
- **Planlagte økter (Økter)**: Sett opp gjenbrukbare økter med valgfri beskrivelse, vilkårlig antall øvelser og **supersett** (uten nøsting), valgfrie sett/reps for styrke, og endre rekkefølge med ▲/▼.
- **Logging (Logg)**: Månedskalender med egne markeringer for styrke og cardio, samt kronologisk **Historikk**-visning med søk og økttypefilter. Logg fra planlagt økt eller egendefinert, tilpass fritt for den aktuelle økten, og logg både styrke- og cardioøkt samme dag.
  - Styrke: sett, reps og vekt (kg) — viser **«Sist: …»** fra forrige økt med samme øvelse, dynamiske placeholders og én-trykks **«Bruk forrige»**.
  - Cardio: tid (min/timer-veksler) og intensitet (1–10).
  - Helhetsvurdering av økten (1–10) og fritekstkommentar.
- **Statistikk**:
  - Periodefilter: 7 dager, 30 dager, 90 dager og alt.
  - Nøkkelkort (antall styrke-/cardioøkter, aktive dager, snitt-rating, cardiotid og totalt volum).
  - Periodefiltrert oversikt over trening (loggede øvelser og sett) per kroppsdel og sorterbar oversikt over antall økter per øvelse (med «Skjul 0»).
  - Vekttrend per styrkeøvelse (linjediagram).
  - **30-dagerstabell** med styrke/cardio-markeringer per dag, gjennomsnittlig rating når begge økter er logget samme dag, og **øvelsesfilter** som viser sett/reps/vekt (eller tid/intensitet for cardio).
- **Mørk/lys-modus**: Toggle i toppbaren og under Innstillinger.
- **Offline-first**: Alle data lagres lokalt i IndexedDB (Dexie) og synkroniseres mot Supabase når nettet er tilgjengelig (sist-skrevet-vinner / last-write-wins med soft-delete tombstones).
- **Eksport**: Semikolon-separert CSV for loggede økter (UTF-8 med BOM) og full sikkerhetskopi i JSON (øvelseskatalog, øktplaner og loggede økter) via native delingsmeny på iOS/Android, med nedlasting som fallback.

## Teknisk stack

- React 18 + TypeScript + Vite 6
- Tailwind CSS 3 (CSS-variabler for mørk/lys modus)
- `vite-plugin-pwa` (manifest + service worker)
- Dexie 4 (IndexedDB) + `@supabase/supabase-js` v2
- `date-fns` 4 (`nb`-locale) + Recharts 2
- Vitest 2 + jsdom + `fake-indexeddb`

## Lokal utvikling og tester

```bash
npm install
npm run dev      # starter lokal dev-server
npm test         # kjører enhetstester (Vitest)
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
2. Kjør hele [`supabase/schema.sql`](supabase/schema.sql) i **SQL Editor**. Skriptet lager skjemaet `styrk` med tabellene `exercises`, `workouts` og `sessions`, indekser og RLS-policyer.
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

- Synkronisering bruker sist-skrevet-vinner (`updated_at`) per oppføring; samtidige redigeringer av samme økt på to enheter overskrives av den nyeste.
- Per øvelse i en logget økt registreres én verdi for sett, reps og vekt (ikke individuelle settvekter).
- Delingsmenyen (share sheet) for CSV-eksport på iOS/Android kan kun verifiseres fullt ut på fysisk enhet.

## Deployment

Repoet deployer automatisk til GitHub Pages (`https://bjeil.github.io/styrk/`) ved push til `main` via `.github/workflows/deploy-pages.yml`.
