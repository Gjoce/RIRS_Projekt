---
name: add-api-endpoint
description: Dodajanje ali spreminjanje backend API končne točke (/api/...) v Backtesting-Tool. Uporabi vedno, ko nova funkcionalnost potrebuje novo pot v backend/src/app.ts, nov handler, avtorizacijo po vlogah, validacijo vhoda ali odgovor, ki ni JSON (npr. CSV).
---

# Nova API končna točka

Backend je `node:http` brez ogrodja. Vse poti so v tabeli `routes` v `backend/src/app.ts`; logika je v modulu domene (`backend/src/<domena>.ts`), ki vrne `Result` in nikoli ne piše neposredno v odgovor.

## Koraki

1. **Preberi zahteve**: ustrezno zgodbo v `docs/05-uporabniske-zgodbe.md` (ali `docs/specs/NNN-*/spec.md`) in pravila vidnosti (P1). Odloči: metoda, pot (angleška, množina: `/api/backtests/:id/...`), vloge, statusne kode.
2. **Handler v modulu domene** (obstoječem ali novem `camelCase.ts`):

   ```ts
   import type { Pool } from 'pg';
   import type { Result, User } from './auth.ts';
   import { viewableBy } from './backtestsApi.ts';

   const NOT_FOUND: Result = { status: 404, body: { error: 'Test ne obstaja' } };

   // Kratek slovenski komentar: kaj vrne, kdo sme, katera zgodba (US-xx).
   export async function getSomething(pool: Pool, user: User, id: string): Promise<Result> {
     if (!/^\d{1,15}$/.test(id)) return NOT_FOUND;
     const { rows } = await pool.query(`SELECT ... FROM backtests b WHERE b.id = $1 AND ${viewableBy(user)}`, [id, user.id]);
     if (!rows[0]) return NOT_FOUND;
     return { status: 200, body: rows[0] };
   }
   ```

   - SQL je raw z `$n` parametri; uporabnikovega vnosa nikoli ne lepi v niz.
   - Vidnost testov: `viewableBy(user)` (branje: lastnik, aktivni mentor, deljeno) oz. `visibleTo(user)` (lastnik in mentor). Parameter `$2` je `user.id`.
   - Statusne kode: `400 { errors: { polje: '...' } }` za neveljaven vnos, `404` za tuj/neobstoječ objekt (ne razkrij obstoja), `403` viden a nedovoljen, `409` napačno stanje.
   - Spremembe več vrstic v transakciji: `pool.connect()`, `BEGIN`/`COMMIT`/`ROLLBACK`, `client.release()` v `finally`.
   - Odgovor, ki ni JSON: vrni `body` kot niz in `headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="..."' }`; preveri, da `send` v `app.ts` tak niz pošlje nespremenjen (in ga ne kodira v JSON); če tega še ne zna, ga najprej razširi in pokrij s testom.
3. **Pot v `app.ts`** (tabela `routes`, ob sorodnih poteh):

   ```ts
   '/api/backtests/:id/something': { GET: guarded(['trader', 'mentor'], async ({ pool, user, params }) => getSomething(pool, user!, params.id!)) },
   ```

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
