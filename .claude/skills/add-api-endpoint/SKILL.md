---
name: add-api-endpoint
description: Dodajanje ali spreminjanje backend API končne točke (/api/...) v Backtesting-Tool. Uporabi vedno, ko nova funkcionalnost potrebuje novo pot v backend/src/app.ts, nov handler, avtorizacijo po vlogah, validacijo vhoda ali odgovor, ki ni JSON (npr. CSV).
---

# Nova API končna točka

Backend je `node:http` brez ogrodja. Vse poti so v tabeli `routes` v `backend/src/app.ts`; logika je v modulu domene (`backend/src/<domena>.ts`), ki vrne `Result` in nikoli ne piše neposredno v odgovor.

## Koraki

1. **Preberi zahteve**: ustrezno zgodbo v `docs/05-uporabniske-zgodbe.md` (ali `docs/specs/NNN-*/spec.md`) in pravila vidnosti (P1). Odloči: metoda, pot (angleška, množina: `/api/backtests/:id/...`), vloge, statusne kode.
2. **Handler v modulu domene** (obstoječem ali novem `camelCase.ts`). Predloga: [examples/handler.example.ts](examples/handler.example.ts), dejanski primer: `backend/src/tradesExport.ts`.

   - SQL je raw s številčenimi parametri (dolar + številka, glej predlogo); uporabnikovega vnosa nikoli ne lepi v niz.
   - Vidnost testov: `viewableBy(user)` (branje: lastnik, aktivni mentor, deljeno) oz. `visibleTo(user)` (lastnik in mentor). Drugi parameter poizvedbe je `user.id` (privzeto v `viewableBy`).
   - Statusne kode: `400 { errors: { polje: '...' } }` za neveljaven vnos, `404` za tuj/neobstoječ objekt (ne razkrij obstoja), `403` viden a nedovoljen, `409` napačno stanje.
   - Spremembe več vrstic v transakciji: `pool.connect()`, `BEGIN`/`COMMIT`/`ROLLBACK`, `client.release()` v `finally`.
   - Odgovor, ki ni JSON: vrni `body` kot niz in `headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="..."' }`; `send` v `app.ts` tak niz pošlje nespremenjen (podprto od specs/001).
3. **Pot v `app.ts`** (tabela `routes`, ob sorodnih poteh; vrstica je na koncu predloge):

   - Vedno `guarded([...])` (razen res javnih poti z `open`). Vloga se preverja na backendu (ADR 0005).
   - Telo zahtevka: `await readJson(req)` (privzeto največ 10 KB). Query: `new URL(req.url ?? '/', 'http://localhost').searchParams`.
   - Nepodprte metode samodejno vrnejo `405`.
4. **Testi**: uporabi skill `write-tests`. Najmanj: uspeh (status + telo), `401` brez seje, `403` napačna vloga, `404` tuj/neobstoječ objekt, `400` neveljaven vnos, mejni primer.
5. **Frontend klic** (če je potreben): samo prek `frontend/src/api.ts` (`getJson`, `postJson` ...) ali `apiUrl(path)` za povezave/prenose; napako prikaži z `errorMessage(data, 'nadomestno besedilo')`.
6. **Dokumentacija**: dodaj vrstico v tabelo endpointov v `README.md` (poglavje 8: metoda, pot, vloga, opis) in po potrebi v `docs/07-implementacijska-dokumentacija.md`.
7. **Preveri**: v `backend/` `npm run lint`, `npm run typecheck`, `npm test` (z bazo, glej AGENTS.md).

## Kontrolni seznam

- [ ] pot v `app.ts` z `guarded` in pravimi vlogami
- [ ] validacija `id` in vhodnih polj, slovenska sporočila
- [ ] vidnost z `viewableBy`/`visibleTo`, tuj objekt = 404
- [ ] testi za uspeh in vse napake
- [ ] README poglavje 8 posodobljeno
- [ ] lint, typecheck, testi zeleni

> Opomba za urejanje tega skilla: v `SKILL.md` ne piši SQL parametrov z dolarjem in številko ali spremenljivke argumentov (dolar + ARGUMENTS), ker jih Claude Code ob nalaganju zamenja z argumenti skilla. Primere kode daj v `examples/`.
