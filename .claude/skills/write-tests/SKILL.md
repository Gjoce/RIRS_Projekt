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

`withApp` ustvari začasno bazo z migracijami in zažene strežnik; `addUser` doda uporabnika z geslom `PASSWORD`; `loginCookie` vrne glavo `Cookie`.

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { addUser, loginCookie, withApp } from './testApp.ts';

// Lastnik t1, tuji trgovec t2, mentor m1 z aktivno povezavo do t1.
async function setup(base: string, pool: Pool) {
  const ids: Record<string, number> = {};
  const cookie: Record<string, string> = {};
  for (const [key, role] of [['t1', 'trader'], ['t2', 'trader'], ['m1', 'mentor']] as const) {
    const email = await addUser(pool, role, `${key}@example.com`);
    ids[key] = Number((await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id);
    cookie[key] = await loginCookie(base, email);
  }
  await pool.query("INSERT INTO mentor_links (mentor_id, trader_id, status) VALUES ($1, $2, 'active')", [ids.m1, ids.t1]);
  const strategy = (await pool.query('SELECT id FROM strategies LIMIT 1')).rows[0].id;
  const backtest = Number((await pool.query(
    `INSERT INTO backtests (owner_id, strategy_id, venue_id, period_from, period_to, results)
     VALUES ($1, $2, 'gross', '2024-01-01', '2024-01-03', $3) RETURNING id`,
    [ids.t1, strategy, JSON.stringify({ trades: [] })])).rows[0].id);
  return { ids, cookie, backtest };
}

test('lastnik dobi 200, tuji trgovec 404', async () => {
  await withApp(async (base, pool) => {
    const { cookie, backtest } = await setup(base, pool);
    const own = await fetch(`${base}/api/backtests/${backtest}/something`, { headers: { Cookie: cookie.t1 } });
    assert.equal(own.status, 200);
    const foreign = await fetch(`${base}/api/backtests/${backtest}/something`, { headers: { Cookie: cookie.t2 } });
    assert.equal(foreign.status, 404);
  });
});
```

- Podatke vstavljaj neposredno v bazo (`pool.query`), ne prek drugih endpointov – test je hitrejši in neodvisen.
- Obvezni primeri za endpoint: uspeh, `401` brez piškotka, `403` napačna vloga, `404` tuj/neobstoječ/neveljaven `id`, `400` neveljaven vnos, mejni primer (prazen seznam, največja dolžina).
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
