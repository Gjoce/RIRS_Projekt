# AGENTS.md

Navodila za kodirne agente (Claude Code, Codex, OpenCode ...). Projekt je **Backtesting-Tool**: spletna aplikacija za backtesting trgovalnih strategij z vlogami trgovec, mentor in administrator. Jezik dokumentacije, komentarjev, sporočil uporabniku in imen testov je **slovenščina**; imena v kodi (spremenljivke, funkcije) so angleška.

## Ukazi

Node.js 24 (backend uporablja vgrajeno izvajanje TypeScripta, brez prevajanja). Ukaze poganjaj v mapi `backend/` oziroma `frontend/`.

| Namen | Backend (`backend/`) | Frontend (`frontend/`) |
|---|---|---|
| Namestitev | `npm ci` | `npm ci` |
| Zagon (razvoj) | `docker compose up --build` v korenu (baza + backend + nginx na http://localhost:18080) | `npm run dev` (Vite; `/api` potrebuje backend) |
| Lint | `npm run lint` (oxlint) | `npm run lint` (oxlint) |
| Tipi | `npm run typecheck` | `npm run typecheck` |
| Testi | `npm test` (potrebuje `DATABASE_URL`, glej spodaj) | `npm test` (Vitest, jsdom) |
| Pokritost | `npm run test:coverage` | `npm run test:coverage` |
| Build | Docker slika (`backend/Dockerfile`) | `npm run build` (tipi + Vite) |

MCP strežnik (`mcp-server/`): `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, z delujočim backendom `npm run smoke`.

Backend testi potrebujejo PostgreSQL. V korenu: `docker compose run --rm --build backend npm test` (zažene bazo,
če še ne teče; storitev `db` ni izpostavljena na `localhost`; potrebuje `.env`). Brez `.env` (tako kot CI):
`docker run -d --rm --name rirs-test-pg -e POSTGRES_USER=backtester -e POSTGRES_PASSWORD=test -e POSTGRES_DB=backtester -p 55432:5432 postgres:16-alpine`,
nato v `backend/` `DATABASE_URL=postgres://backtester:test@localhost:55432/backtester npm test`; na koncu `docker stop rirs-test-pg`.
Vsak testni fajl ustvari in izbriše svojo začasno bazo `test_...`.
Testi, ki ne potrebujejo baze (npr. `cors.test.ts`, `session.test.ts`), tečejo z `node --test src/<ime>.test.ts`.

## Pravilo pred oddajo spremembe

Preden rečeš, da je naloga končana, ali odpreš PR, **sam zaženi** v vsaki spremenjeni mapi:
`npm run lint`, `npm run typecheck` in `npm test`. Če kaj pade, popravi in ponovi. Če backend testov ne moreš zagnati (ni baze), to izrecno povej in navedi, kateri testi niso bili pognani. CI (`.github/workflows/ci-cd.yml`) izvaja enake ukaze in mora ostati zelen.

## Struktura

```
backend/src/app.ts          usmerjevalnik: tabela poti -> handler, guarded(vloge, ...) za avtorizacijo
backend/src/<domena>.ts     poslovna logika po domenah (auth, strategies, backtestsApi, comments, mentorLinks ...)
backend/src/<domena>.test.ts testi ob kodi (node:test); testApp.ts in testDb.ts sta pomočnika za teste z bazo
backend/src/simulation.ts   čista simulacija poslov in stroškov; propRules.ts pravila financiranega računa
backend/src/strategy*.ts    izvajanje strategij v izoliranem delavcu (ADR 0008)
backend/db/migrations/      oštevilčene SQL migracije (NNN_ime.sql), izvedejo se ob zagonu
frontend/src/main.ts        zagon, hash usmerjanje (#backtests/12), meni po vlogi
frontend/src/pages.ts       stran -> render funkcija; vsaka stran je svoj modul (result.ts, strategies.ts ...)
frontend/src/api.ts         getJson/postJson/... (VITE_API_URL), errorMessage
frontend/src/ui.ts          skupni gradniki (button, confirmButton, toast, emptyState)
frontend/src/style.css      design system s CSS tokeni (light/dark)
mcp-server/src/             MCP strežnik za agente: client.ts (prijava v API), server.ts (orodja, viri)
data/<TICKER>/*.parquet     minutne svečke (BTCUSDT, EURUSD 2025), berejo se z DuckDB
docs/                       zasnova, zgodbe, model, arhitektura, ADR, wireframi, specs/
```

## Dokumentacija: kdaj jo prebrati

- `docs/05-uporabniske-zgodbe.md` – **pred vsako spremembo funkcionalnosti**: merila sprejemljivosti (US-01 … US-17) in pravila (P1 vidnost ...).
- `docs/03-podatkovni-model.md` – pred spremembo sheme ali poizvedb.
- `docs/07-implementacijska-dokumentacija.md` – pravila simulacije, API, vloge, znana odstopanja.
- `docs/adr/` – pred arhitekturno spremembo (nova storitev, knjižnica, način avtentikacije, shranjevanje). Nova odločitev = nov ADR (skill `write-adr`).
- `docs/specs/NNN-ime/` – specifikacija, načrt in naloge funkcionalnosti v razvoju; pred implementacijo preberi vse tri.
- `README.md` – seznam endpointov (poglavje 8) dopolni ob vsakem novem endpointu.

## Konvencije

- **Backend:** samo `node:http` in `pg` z **raw SQL** in parametri (`$1`), brez ORM in ogrodij. Handler vrne `Result { status, body, headers? }` (`auth.ts`), ne piše v `res`.
- **Avtorizacija** je vedno na backendu: pot v `app.ts` ovij z `guarded([...vloge], ...)`. Dostop do testov omejuj z `visibleTo(user)` / `viewableBy(user)` iz `backtestsApi.ts`. Tuj ali neobstoječ objekt je `404`, viden a nedovoljen `403`, napačno stanje `409` (README, pogl. 8).
- **Validacija:** `id` preveri z `/^\d{1,15}$/` (sicer 404). Napake polj vrni kot `400 { errors: { polje: 'sporočilo' } }`, splošne kot `{ error: '...' }`. Sporočila so slovenska.
- **Imena:** datoteke `camelCase.ts`, funkcije glagol + samostalnik (`listComments`, `addComment`), konstante `UPPER_SNAKE`. Poti API so slovenske samo v frontendu (`#strategije`), API je angleški (`/api/backtests/:id/trades`).
- **Frontend:** čist TypeScript + DOM (brez ogrodja). Uporabnikov vnos nikoli ne gre v `innerHTML`; uporabi `textContent`. Klici API samo prek `api.ts` (prenosi datotek z `downloadFile`, ne z `<a href>`, ker backend teče na drugi domeni). CSS razredov ne izmišljuj: pred uporabo preveri `style.css` (gumbi imajo samo privzeti slog in `primary`).
- **Testi:** backend `node:test` + `node:assert/strict`, API testi prek `withApp`, `addUser`, `loginCookie` (`testApp.ts`). Frontend Vitest ob modulu (`ime.test.ts`). Imena testov so slovenski stavki, ki opišejo pričakovano vedenje. Glej skill `write-tests`.
- **Commiti:** `tip(obseg): opis` (npr. `feat(backtests): ...`, `fix(ci): ...`, `docs(readme): ...`), delo v ločeni veji, v `main` samo prek PR.

## Česa ne spreminjaj brez izrecne potrditve uporabnika

- obstoječih migracij v `backend/db/migrations/` (sprememba sheme = **nova** datoteka z naslednjo številko),
- `.github/workflows/` (CI/CD in namestitev),
- `.env`, `.env.example`, `docker-compose.yml`, `Dockerfile*`, `frontend/nginx.conf` (okolje in namestitev),
- `data/` (cenovni podatki), `.claude/settings.json`, `.mcp.json`,
- `package.json` odvisnosti (nova knjižnica zahteva utemeljitev, po potrebi ADR).

Ne commitaj in ne pushaj brez prošnje uporabnika. Nikoli ne uporabljaj `git push --force`, `git reset --hard` na deljenih vejah ali `--no-verify`.

## Varnostne omejitve agenta

Nastavljene so v `.claude/settings.json` (velja za Claude Code; pri drugih orodjih upoštevaj enaka pravila):

- **Branje prepovedano:** `.env`, `.env.*` (razen `.env.example`), `*.pem`, `*.key`, `id_rsa*`, `secrets/**`.
- **Ukazi prepovedani:** `rm -rf`, `git push --force` / `-f`, `git reset --hard`, `git clean -f`, `docker system prune`, `curl ... | sh`.
- **Ukazi z vprašanjem:** `git push`, `git commit`, `npm install <paket>`, `docker compose down -v` (izbriše bazo).
- **Hook:** po vsakem urejanju `.ts` datoteke v `backend/src` ali `frontend/src` se samodejno zažene oxlint na tej datoteki (`.claude/hooks/lint-changed.mjs`); napake vrne agentu, da jih takoj popravi. Uvoz dodaj v istem urejanju kot kodo, ki ga uporablja, sicer hook vmes javi `no-unused-vars`.
- Skrivnosti (JWT, gesla, GitHub token) so samo v okoljskih spremenljivkah, nikoli v kodi ali konfiguraciji.

## Skills (`.claude/skills/`)

| Skill | Kdaj |
|---|---|
| `add-api-endpoint` | nova ali spremenjena backend pot (`/api/...`) z avtorizacijo, validacijo in testi |
| `write-tests` | pisanje backend (node:test) ali frontend (Vitest) testov po konvencijah projekta |
| `write-adr` | zapis arhitekturne odločitve v `docs/adr/` |
| `spec-feature` | nova funkcionalnost po specifikacijskem toku (spec -> plan -> tasks -> implementacija) |
| `add-mcp-tool` | novo orodje ali vir v `mcp-server/` (agentu dosegljiv endpoint) |

Pri urejanju skillov: v `SKILL.md` ne piši dolarja s številko (npr. SQL parametrov) – Claude Code jih ob nalaganju zamenja z argumenti skilla. Primere kode daj v `examples/` ob skillu.

## MCP (`.mcp.json`)

- `playwright` – brskalnik za ročno preverjanje frontenda (npr. http://localhost:18080 ali nameščena aplikacija). Uporablja nameščen Google Chrome (`--browser chrome`); posnetki in prenosi gredo v `.playwright-mcp/` (v `.gitignore`). Elemente izbiraš s parametrom `target` (ref iz posnetka).
- `github` – PR-ji, issueji in CI statusi repozitorija; token iz okoljske spremenljivke `GITHUB_PERSONAL_ACCESS_TOKEN`.
- `backtester` – lasten strežnik (`mcp-server/`): agent uporablja aplikacijo (podatki, zagon in rezultati testov, oddaja) z ločenim agentnim računom; poverilnice v `mcp-server/.env` (ni v repozitoriju). Za preverjanje vedenja aplikacije (npr. po spremembi simulacije) raje uporabi to orodje kot ročne `curl` klice. Orodja in viri: `mcp-server/README.md`.

Na Windows brez WSL (stdio MCP prek `npx`) glej README, poglavje 14.
