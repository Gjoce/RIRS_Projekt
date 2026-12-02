import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { addUser, loginCookie, withApp } from './testApp.ts';
import { writeTestParquet } from './testData.ts';

// Izbris osnutka (US-19, docs/specs/002-brisanje-osnutka). Testi so pravi (izračunani prek API nad majhnim Parquetom),
// da ima test sredstva in zgodovino stanj, ki se morajo izbrisati s kaskado.
const JAN1 = Date.UTC(2024, 0, 1);
const send = (base: string, method: string, path: string, cookie?: string) => fetch(base + path, { method, headers: cookie ? { Cookie: cookie } : {} });

async function withData(fn: (base: string, pool: Pool) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'data-'));
  try {
    await writeTestParquet(dir, 'BTCUSDT', 'a.parquet', JAN1, 3 * 1440);
    await withApp(fn, dir);
  } finally {
    await rm(dir, { recursive: true });
  }
}

// Trgovca t1 (lastnik, mentor m1) in t2, mentor m1, administrator.
async function setup(base: string, pool: Pool) {
  const id: Record<string, number> = {};
  const cookie: Record<string, string> = {};
  for (const [key, role] of [['t1', 'trader'], ['t2', 'trader'], ['m1', 'mentor'], ['admin', 'admin']] as const) {
    const email = await addUser(pool, role, `${key}@example.com`);
    id[key] = Number((await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id);
    cookie[key] = await loginCookie(base, email);
  }
  await pool.query("INSERT INTO mentor_links (mentor_id, trader_id, status) VALUES ($1, $2, 'active')", [id.m1, id.t1]);
  const strategy = Number((await pool.query("SELECT id FROM strategies WHERE name = 'Nakup in zadrži'")).rows[0].id);
  const create = async () => {
    const res = await fetch(`${base}/api/backtests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie.t1! },
      body: JSON.stringify({ strategy_id: strategy, instruments: ['BTCUSDT'], venue_id: 'gross', from: '2024-01-01', to: '2024-01-03' }),
    });
    assert.equal(res.status, 201);
    return ((await res.json()) as { id: number }).id;
  };
  const setStatus = (testId: number, status: string) =>
    pool.query('UPDATE backtests SET status = $2, reviewer_id = $3 WHERE id = $1', [testId, status, status === 'draft' ? null : id.m1]);
  const del = (testId: number | string, who: string | null = 't1') => send(base, 'DELETE', `/api/backtests/${testId}`, who ? cookie[who] : undefined);
  const exists = async (testId: number) => (await pool.query('SELECT 1 FROM backtests WHERE id = $1', [testId])).rowCount === 1;
  return { cookie, create, setStatus, del, exists };
}

test('lastnik izbriše osnutek: 200, test izgine iz seznama in strani, sredstva in zgodovina se izbrišejo', async () => {
  await withData(async (base, pool) => {
    const { cookie, create, del } = await setup(base, pool);
    const testId = await create();
    await pool.query("INSERT INTO status_history (backtest_id, from_status, to_status, changed_by) SELECT $1, 'draft', 'submitted', owner_id FROM backtests WHERE id = $1", [testId]);
    const res = await del(testId);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { id: testId, deleted: true });
    assert.equal((await send(base, 'GET', `/api/backtests/${testId}`, cookie.t1)).status, 404);
    const list = (await (await send(base, 'GET', '/api/backtests', cookie.t1)).json()) as { id: number }[];
    assert.ok(!list.some((t) => t.id === testId));
    for (const table of ['backtest_instruments', 'status_history']) {
      assert.equal((await pool.query(`SELECT 1 FROM ${table} WHERE backtest_id = $1`, [testId])).rowCount, 0, table);
    }
  });
});

test('test, ki ni osnutek, vrne 409 in ostane', async () => {
  await withData(async (base, pool) => {
    const { create, setStatus, del, exists } = await setup(base, pool);
    for (const status of ['submitted', 'in_review', 'changes_requested', 'approved', 'withdrawn']) {
      const testId = await create();
      await setStatus(testId, status);
      const res = await del(testId);
      assert.equal(res.status, 409, status);
      assert.deepEqual(await res.json(), { error: 'Izbrisati je mogoče samo osnutek' });
      assert.ok(await exists(testId), status);
    }
  });
});

test('tuj test (tudi deljen) in neobstoječ ali neveljaven id vrnejo 404', async () => {
  await withData(async (base, pool) => {
    const { create, del, exists } = await setup(base, pool);
    const testId = await create();
    await pool.query("UPDATE backtests SET visibility = 'shared' WHERE id = $1", [testId]);
    assert.equal((await del(testId, 't2')).status, 404);
    assert.ok(await exists(testId));
    assert.equal((await del(999999)).status, 404);
    assert.equal((await del('abc')).status, 404);
  });
});

test('mentor in administrator dobita 403, neprijavljen 401', async () => {
  await withData(async (base, pool) => {
    const { create, setStatus, del, exists } = await setup(base, pool);
    const draft = await create();
    const submitted = await create();
    await setStatus(submitted, 'submitted');
    assert.equal((await del(submitted, 'm1')).status, 403);
    assert.equal((await del(draft, 'admin')).status, 403);
    assert.equal((await del(draft, null)).status, 401);
    assert.ok(await exists(draft));
    assert.ok(await exists(submitted));
  });
});

test('izbris ponovitve ohrani prejšnji test in ga je mogoče znova ponoviti', async () => {
  await withData(async (base, pool) => {
    const { cookie, create, setStatus, del, exists } = await setup(base, pool);
    const original = await create();
    await setStatus(original, 'changes_requested');
    const retest = async () => send(base, 'POST', `/api/backtests/${original}/retest`, cookie.t1);
    const first = await retest();
    assert.equal(first.status, 201);
    const copy = ((await first.json()) as { id: number }).id;
    assert.equal((await retest()).status, 409, 'drugič ni mogoče ponoviti');
    assert.equal((await del(copy)).status, 200);
    assert.ok(await exists(original));
    assert.equal((await pool.query('SELECT status FROM backtests WHERE id = $1', [original])).rows[0].status, 'changes_requested');
    assert.equal((await retest()).status, 201, 'po izbrisu ponovitve je mogoče znova ponoviti');
  });
});
