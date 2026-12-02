# 001 – Naloge

Načrt: [plan.md](plan.md)

- [x] **T1** – `send` v `app.ts` pošlje niz nespremenjen, če `Content-Type` ni JSON
  - Datoteke: `backend/src/app.ts`
  - Končano, ko: obstoječi testi so zeleni, JSON odgovori so nespremenjeni (pokrije API test v T3).
- [x] **T2** – čiste funkcije `toCsv` in `tradesCsv` z enotskimi testi (skill `write-tests`)
  - Datoteke: `backend/src/tradesExport.ts`, `backend/src/tradesExport.test.ts`
  - Končano, ko: testi za ubežne znake, BOM, glavo, obliko časa in števil, neto = bruto − provizija − razpon in prazen seznam tečejo z `node --test` brez baze.
- [x] **T3** – handler `exportTrades` in pot `GET /api/backtests/:id/trades/export` (skill `add-api-endpoint`) z API testi
  - Datoteke: `backend/src/tradesExport.ts`, `backend/src/app.ts`, `backend/src/tradesExportApi.test.ts`
  - Končano, ko: testi za lastnika (vseh 25 poslov po vrsti, glave), deljeni test, tuj zasebni 404, mentorja (oddan 200, osnutek 404), admin 403, brez seje 401, neveljaven id 404, nespremenjen `results` in test brez poslov so zeleni.
- [x] **T4** – `downloadFile` v `api.ts` s testom
  - Datoteke: `frontend/src/api.ts`, `frontend/src/trades.test.ts` (testi `downloadFile` so ob testih gumba, ker si delita lažiran `fetch`)
  - Končano, ko: test preveri prenos ob 200 (Blob URL, ime datoteke, sprostitev URL) in da ob napaki ne prenese ničesar.
- [x] **T5** – gumb »Izvozi CSV« v `trades.ts` s testom
  - Datoteke: `frontend/src/trades.ts`, `frontend/src/trades.test.ts`
  - Končano, ko: gumb je viden pri testu s posli in brez njih, klik pokliče izvoz z imenom `test-<id>-posli.csv`, `401` pokliče `onUnauthorized`.
- [x] **T6** – dokumentacija
  - Datoteke: `README.md` (pogl. 8), `docs/05-uporabniske-zgodbe.md` (US-18), `docs/07-implementacijska-dokumentacija.md`, `.claude/skills/add-api-endpoint/SKILL.md`
- [x] **T7** – lint, tipi in testi v `backend/` in `frontend/`; ročni preizkus v brskalniku prek Playwright MCP
