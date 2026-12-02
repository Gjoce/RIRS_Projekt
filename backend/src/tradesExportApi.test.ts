import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { addUser, loginCookie, withApp } from './testApp.ts';

// Trgovca t1 (lastnik) in t2, mentor m1 (aktiven učenec t1), mentor m2 (brez učencev) in administrator.
// Test ima 25 poslov (več kot ena stran po 20), vstavljenih v obratnem vrstnem redu, da preverimo razvrstitev.
async function setup(base: string, pool: Pool) {
  const id: Record<string, number> = {};
  const cookie: Record<string, string> = {};
  for (const [key, role] of [['t1', 'trader'], ['t2', 'trader'], ['m1', 'mentor'], ['m2', 'mentor'], ['admin', 'admin']] as const) {
    const email = await addUser(pool, role, `${key}@example.com`);
    id[key] = Number((await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id);
    cookie[key] = await loginCookie(base, email);
  }
  await pool.query("INSERT INTO mentor_links (mentor_id, trader_id, status) VALUES ($1, $2, 'active')", [id.m1, id.t1]);
  const strategy = (await pool.query('SELECT id FROM strategies LIMIT 1')).rows[0].id;
  const trades = Array.from({ length: 25 }, (_, i) => {
    const n = 25 - i; // obraten vrstni red
    return { ticker: 'BTCUSDT', side: n % 2 ? 'long' : 'short', entryTime: n * 60_000, exitTime: n * 60_000 + 30_000, entryPrice: 100 + n, exitPrice: 101 + n, quantity: 1, grossProfit: 1, commission: 0.1, spreadCost: 0.05, netProfit: 0.85 };
  });
  const make = async (status: string, visibility: string, list: unknown[] = trades) =>
    Number((await pool.query(
      `INSERT INTO backtests (owner_id, strategy_id, venue_id, period_from, period_to, results, status, visibility, reviewer_id)
       VALUES ($1, $2, 'gross', '2024-01-01', '2024-01-03', $3, $4, $5, $6) RETURNING id`,
      [id.t1, strategy, JSON.stringify({ netProfit: 21.25, trades: list }), status, visibility, status === 'draft' ? null : id.m1])).rows[0].id);
  const exportAs = (who: string | null, backtest: number | string) =>
    fetch(`${base}/api/backtests/${backtest}/trades/export`, { headers: who ? { Cookie: cookie[who]! } : {} });
  return { make, exportAs };
}

test('lastnik prenese CSV z vsemi 25 posli po času vstopa in glavami za prenos', async () => {
  await withApp(async (base, pool) => {
    const { make, exportAs } = await setup(base, pool);
    const backtest = await make('draft', 'private');
    const res = await exportAs('t1', backtest);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal(res.headers.get('content-disposition'), `attachment; filename="test-${backtest}-posli.csv"`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.deepEqual(Array.from(bytes.subarray(0, 3)), [0xef, 0xbb, 0xbf], 'datoteka se začne z UTF-8 BOM, ne z narekovajem JSON');
    const rows = new TextDecoder().decode(bytes).split('\r\n').filter(Boolean);
    assert.equal(rows.length, 26);
    assert.equal(rows[1], '1,BTCUSDT,dolga,1970-01-01 00:01:00,1970-01-01 00:01:30,101,102,1,1,0.1,0.05,0.85');
    assert.match(rows[25]!, /^25,BTCUSDT,dolga,1970-01-01 00:25:00,/);
  });
});

test('deljen test lahko izvozi drug trgovec, zasebnega pa ne (404)', async () => {
  await withApp(async (base, pool) => {
    const { make, exportAs } = await setup(base, pool);
    assert.equal((await exportAs('t2', await make('draft', 'shared'))).status, 200);
    const priv = await exportAs('t2', await make('draft', 'private'));
    assert.equal(priv.status, 404);
    assert.deepEqual(await priv.json(), { error: 'Test ne obstaja' });
  });
});

test('mentor aktivnega učenca izvozi oddan test, osnutka in tujih testov ne vidi (404)', async () => {
  await withApp(async (base, pool) => {
    const { make, exportAs } = await setup(base, pool);
    const submitted = await make('submitted', 'private');
    assert.equal((await exportAs('m1', submitted)).status, 200);
    assert.equal((await exportAs('m1', await make('draft', 'private'))).status, 404);
    assert.equal((await exportAs('m2', submitted)).status, 404);
  });
});

test('administrator dobi 403, neprijavljen 401, neveljaven ali neobstoječ id 404', async () => {
  await withApp(async (base, pool) => {
    const { make, exportAs } = await setup(base, pool);
    const backtest = await make('draft', 'private');
    assert.equal((await exportAs('admin', backtest)).status, 403);
    assert.equal((await exportAs(null, backtest)).status, 401);
    assert.equal((await exportAs('t1', 'abc')).status, 404);
    assert.equal((await exportAs('t1', 999999)).status, 404);
  });
});

test('test brez poslov vrne samo glavo, izvoz rezultatov ne spremeni', async () => {
  await withApp(async (base, pool) => {
    const { make, exportAs } = await setup(base, pool);
    const empty = await make('draft', 'private', []);
    const before = (await pool.query('SELECT results FROM backtests WHERE id = $1', [empty])).rows[0].results;
    const res = await exportAs('t1', empty);
    assert.equal(res.status, 200);
    // res.text() ob dekodiranju odstrani BOM; prisotnost BOM preveri prvi test na bajtih.
    assert.deepEqual((await res.text()).split('\r\n').filter(Boolean), ['#,sredstvo,smer,vstop,izstop,vstopna_cena,izstopna_cena,kolicina,bruto,provizija,razpon,neto']);
    const after = (await pool.query('SELECT results FROM backtests WHERE id = $1', [empty])).rows[0].results;
    assert.deepEqual(after, before);
  });
});
