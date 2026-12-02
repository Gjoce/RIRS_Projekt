# 002 – Naloge

Načrt: [plan.md](plan.md)

- [x] **T1** – `deleteBacktest` in pot `DELETE /api/backtests/:id` (skill `add-api-endpoint`)
  - Datoteke: `backend/src/backtestsApi.ts`, `backend/src/app.ts`
  - Končano, ko: lint in tipi zeleni; vedenje pokrije T2.
- [x] **T2** – API testi izbrisa (skill `write-tests`)
  - Datoteke: `backend/src/backtestDelete.test.ts`
  - Končano, ko: lastnik izbriše osnutek (GET nato 404, ni v seznamu, kaskadni izbris), 409 za vseh pet drugih stanj, tuj deljen 404, neobstoječ/neveljaven 404, mentor 403, admin 403, brez seje 401, izbris ponovitve omogoči novo ponovitev.
- [x] **T3** – gumb »Izbriši test« v `review.ts` s testi
  - Datoteke: `frontend/src/review.ts`, `frontend/src/review.test.ts`
  - Končano, ko: gumb je samo pri lastnem osnutku, izbris zahteva potrditev, ob 200 toast in `#backtests`, ob 409 sporočilo.
- [x] **T4** – MCP orodje `delete_draft_backtest` s testom (skill `add-mcp-tool`)
  - Datoteke: `mcp-server/src/server.ts`, `mcp-server/src/server.test.ts`
  - Končano, ko: orodje ima `destructiveHint: true`, pošlje `DELETE`, 409 vrne kot `isError`.
- [x] **T5** – dokumentacija
  - Datoteke: `README.md` (pogl. 8), `docs/05-uporabniske-zgodbe.md` (US-19), `docs/07-implementacijska-dokumentacija.md`, `mcp-server/README.md`
- [x] **T6** – lint, tipi, testi v `backend/`, `frontend/`, `mcp-server/`; ročni preizkus izbrisa prek MCP z lokalnim backendom
