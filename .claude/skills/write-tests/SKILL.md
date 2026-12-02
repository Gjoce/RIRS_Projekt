---
name: write-tests
description: Pisanje testov po konvencijah Backtesting-Tool – backend z node:test (API testi nad začasno bazo prek withApp ali čisti enotski testi) in frontend z Vitest/jsdom. Uporabi pri vsaki novi ali spremenjeni funkcionalnosti, popravku napake ali ko uporabnik prosi za teste.
---

# Testi po konvencijah projekta

## Splošno

- Test je ob kodi: `backend/src/<modul>.test.ts`, `frontend/src/<modul>.test.ts`.
- Ime testa je **slovenski stavek**, ki pove pričakovano vedenje: `'mentor doda komentar med pregledom: ...'`, `'tuj test vrne 404'`.
- En test = eno vedenje; pri API testih preveri status **in** telo.
- Ne spreminjaj produkcijske kode samo zato, da bi bil test lažji, razen če gre za čisto funkcijo, ki jo izvoziš.

## Backend: enotski test (brez baze)

Za čiste funkcije (`simulation.ts`, `propRules.ts`, `cors.ts`, pretvorbe v CSV ...):

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { toCsv } from './export.ts';

describe('toCsv', () => {
  test('besedilo z vejico ali narekovajem je v narekovajih', () => {
    assert.equal(toCsv([['a,b', 'c"d']]), '"a,b","c""d"\r\n');
  });
});
```

Zaženeš brez baze: `node --test src/<modul>.test.ts`.

## Backend: API test (z bazo)

`withApp` ustvari začasno bazo z migracijami in zažene strežnik; `addUser` doda uporabnika z geslom `PASSWORD`; `loginCookie` vrne glavo `Cookie`. Predloga: [examples/api.example.test.ts](examples/api.example.test.ts), dejanski primer: `backend/src/tradesExportApi.test.ts`.

- Podatke vstavljaj neposredno v bazo (`pool.query`), ne prek drugih endpointov – test je hitrejši in neodvisen.
- Obvezni primeri za endpoint: uspeh, `401` brez piškotka, `403` napačna vloga, `404` tuj/neobstoječ/neveljaven `id`, `400` neveljaven vnos, mejni primer (prazen seznam, največja dolžina).
- `Response.text()` odstrani UTF-8 BOM; BOM preverjaj na bajtih (`new Uint8Array(await res.arrayBuffer())`).
- Za teste s svečkami poglej `testData.ts` in `candles.test.ts` (ustvarijo majhen Parquet v začasni mapi).
- Zagon: v korenu `docker compose run --rm --build backend npm test` ali z `DATABASE_URL` v `backend/` `npm test`.

## Frontend: Vitest

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('modul', () => {
  it('ob napaki strežnika prikaže sporočilo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Napaka' }), { status: 500 })));
    expect(await getJson('/api/x')).toEqual({ status: 500, data: { error: 'Napaka' } });
  });
});
```

- Okolje je jsdom: DOM gradnike preverjaj z `querySelector`, `textContent`, `click()`.
- `fetch` lažiraj z `vi.stubGlobal`; `matchMedia` in `localStorage` po potrebi lažiraj.
- Zagon: v `frontend/` `npm test` (ali `npm run test:coverage`).

## Pred koncem

V vsaki spremenjeni mapi: `npm run lint`, `npm run typecheck`, `npm test`. Če kateri test ni bil pognan (npr. ni baze), to povej.

> Opomba za urejanje tega skilla: v `SKILL.md` ne piši SQL parametrov z dolarjem in številko, ker jih Claude Code ob nalaganju zamenja z argumenti skilla. Primere kode daj v `examples/`.
