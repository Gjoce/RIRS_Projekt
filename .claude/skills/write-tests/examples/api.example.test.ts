// Primer API testa z bazo po konvencijah projekta (dejanski primer: backend/src/tradesExportApi.test.ts).
// Datoteka je samo predloga za agenta; ni del gradnje.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { addUser, loginCookie, withApp } from './testApp.ts';

// Lastnik t1, tuji trgovec t2, mentor m1 z aktivno povezavo do t1.
async function setup(base: string, pool: Pool) {
  const id: Record<string, number> = {};
  const cookie: Record<string, string> = {};
  for (const [key, role] of [['t1', 'trader'], ['t2', 'trader'], ['m1', 'mentor']] as const) {
    const email = await addUser(pool, role, `${key}@example.com`);
    id[key] = Number((await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id);
    cookie[key] = await loginCookie(base, email);
  }
  await pool.query("INSERT INTO mentor_links (mentor_id, trader_id, status) VALUES ($1, $2, 'active')", [id.m1, id.t1]);
  const strategy = (await pool.query('SELECT id FROM strategies LIMIT 1')).rows[0].id;
  const backtest = Number((await pool.query(
    `INSERT INTO backtests (owner_id, strategy_id, venue_id, period_from, period_to, results)
     VALUES ($1, $2, 'gross', '2024-01-01', '2024-01-03', $3) RETURNING id`,
    [id.t1, strategy, JSON.stringify({ trades: [] })])).rows[0].id);
  return { id, cookie, backtest };
}

test('lastnik dobi 200, tuji trgovec 404', async () => {
  await withApp(async (base, pool) => {
    const { cookie, backtest } = await setup(base, pool);
    const own = await fetch(`${base}/api/backtests/${backtest}/something`, { headers: { Cookie: cookie.t1! } });
    assert.equal(own.status, 200);
    const foreign = await fetch(`${base}/api/backtests/${backtest}/something`, { headers: { Cookie: cookie.t2! } });
    assert.equal(foreign.status, 404);
  });
});
