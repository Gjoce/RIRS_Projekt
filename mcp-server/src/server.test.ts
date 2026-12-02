import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { BacktesterClient, configFromEnv, errorText } from './client.ts';
import { compactResults, createServer } from './server.ts';

type Route = (body: unknown) => { status: number; body: unknown; headers?: Record<string, string> };
interface Call { method: string; path: string; body: unknown; cookie: string | null }

// Lažni backend: poti "METODA /pot" -> odgovor; beleži klice. Prijava vrne piškotek token=t<n>.
function fakeBackend(routes: Record<string, Route>) {
  const calls: Call[] = [];
  let logins = 0;
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const cookie = new Headers(init?.headers).get('cookie');
    calls.push({ method, path: url.pathname + url.search, body, cookie });
    if (url.pathname === '/api/auth/login') {
      logins += 1;
      return new Response(JSON.stringify({ id: 9, role: 'trader' }), { status: 200, headers: { 'Set-Cookie': `token=t${logins}; Path=/; HttpOnly` } });
    }
    const route = routes[`${method} ${url.pathname + url.search}`];
    if (!route) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
    const out = route(body);
    const text = typeof out.body === 'string' ? out.body : JSON.stringify(out.body);
    return new Response(text, { status: out.status, headers: out.headers });
  }) as typeof fetch;
  return { calls, fetchFn, logins: () => logins };
}

async function connect(routes: Record<string, Route>) {
  const backend = fakeBackend(routes);
  const server = createServer(new BacktesterClient({ baseUrl: 'http://api.test', email: 'agent@example.com', password: 'geslo1234', fetch: backend.fetchFn }));
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as { type: string; text: string }[]).map((c) => c.text).join('');
    return { isError: res.isError === true, text };
  };
  return { client, call, backend };
}

const RUN = { strategy_id: 1, instruments: ['BTCUSDT'], venue_id: 'gross', from: '2025-03-01', to: '2025-03-10' };

describe('MCP strežnik', () => {
  test('ponuja orodja za branje in pisanje ter vira', async () => {
    const { client } = await connect({});
    const tools = (await client.listTools()).tools;
    assert.deepEqual(tools.map((t) => t.name).sort(), ['delete_draft_backtest', 'export_trades_csv', 'get_backtest', 'list_backtests', 'list_reference_data', 'run_backtest', 'submit_backtest']);
    assert.equal(tools.find((t) => t.name === 'run_backtest')!.annotations?.readOnlyHint, false);
    assert.equal(tools.find((t) => t.name === 'get_backtest')!.annotations?.readOnlyHint, true);
    assert.equal(tools.find((t) => t.name === 'delete_draft_backtest')!.annotations?.destructiveHint, true);
    for (const tool of tools) assert.ok((tool.description ?? '').length > 40, `${tool.name} ima opis`);
    const resources = (await client.listResources()).resources.map((r) => r.uri).sort();
    assert.deepEqual(resources, ['backtester://docs/data-model', 'backtester://reference/available-data']);
  });

  test('run_backtest pošlje veljaven zahtevek, se prej prijavi in krivuljo kapitala skrajša', async () => {
    const curve = Array.from({ length: 100 }, (_, i) => ({ date: `d${i}`, equity: i }));
    const { call, backend } = await connect({
      'POST /api/backtests': () => ({ status: 201, body: { id: 42, status: 'draft', from: '2025-03-01', to: '2025-03-10', results: { netProfit: 12, equityCurve: curve } } }),
    });
    const res = await call('run_backtest', RUN);
    assert.equal(res.isError, false);
    const body = JSON.parse(res.text);
    assert.equal(body.id, 42);
    assert.deepEqual(body.results.equityCurve.points, 100);
    assert.equal(body.results.equityCurve.last.length, 3);
    const post = backend.calls.find((c) => c.method === 'POST' && c.path === '/api/backtests')!;
    assert.deepEqual(post.body, { ...RUN, timeframe: '1d' });
    assert.equal(post.cookie, 'token=t1');
  });

  test('run_backtest zavrne neveljavne argumente, preden pokliče backend', async () => {
    const { call, backend } = await connect({});
    assert.equal((await call('run_backtest', { ...RUN, from: '2025-03-10', to: '2025-03-01' })).isError, true);
    assert.equal((await call('run_backtest', { ...RUN, from: '2025-02-30' })).isError, true);
    assert.equal((await call('run_backtest', { ...RUN, instruments: [] })).isError, true);
    assert.equal((await call('run_backtest', { ...RUN, timeframe: '2h' })).isError, true);
    assert.equal((await call('run_backtest', { ...RUN, strategy_id: -1 })).isError, true);
    assert.equal(backend.calls.length, 0);
  });

  test('napako backenda vrne kot rezultat z isError in sporočilom strežnika', async () => {
    const { call } = await connect({
      'POST /api/backtests': () => ({ status: 400, body: { errors: { instruments: 'Za sredstvo ETHUSDT ni zgodovinskih podatkov' } } }),
      'POST /api/backtests/7/submit': () => ({ status: 409, body: { error: 'Najprej se poveži z mentorjem' } }),
    });
    const run = await call('run_backtest', { ...RUN, instruments: ['ETHUSDT'] });
    assert.equal(run.isError, true);
    assert.match(run.text, /400: instruments – Za sredstvo ETHUSDT ni zgodovinskih podatkov/);
    const submit = await call('submit_backtest', { id: 7 });
    assert.equal(submit.isError, true);
    assert.match(submit.text, /409: Najprej se poveži z mentorjem/);
  });

  test('ob 401 (potekla seja) se odjemalec enkrat znova prijavi in ponovi zahtevek', async () => {
    let first = true;
    const { call, backend } = await connect({
      'GET /api/backtests?scope=mine': () => {
        if (first) { first = false; return { status: 401, body: { error: 'Prijava je obvezna' } }; }
        return { status: 200, body: [{ id: 1, status: 'draft' }, { id: 2, status: 'approved' }] };
      },
    });
    const res = await call('list_backtests', { status: 'approved' });
    assert.deepEqual(JSON.parse(res.text), { total: 1, backtests: [{ id: 2, status: 'approved' }] });
    assert.equal(backend.logins(), 2);
  });

  test('list_reference_data vrne samo sredstva s podatki in strategije brez izvorne kode', async () => {
    const { call } = await connect({
      'GET /api/instruments': () => ({ status: 200, body: [{ ticker: 'BTCUSDT', candles: 10 }, { ticker: 'ETHUSDT', candles: 0 }] }),
      'GET /api/strategies': () => ({ status: 200, body: [{ id: 1, name: 'EMA', source: 'function strategy(){}', system: true }] }),
    });
    const res = JSON.parse((await call('list_reference_data', { kind: 'instruments' })).text);
    assert.deepEqual(res, { instruments: [{ ticker: 'BTCUSDT', candles: 10 }] });
    const strategies = JSON.parse((await call('list_reference_data', { kind: 'strategies' })).text).strategies;
    assert.equal(strategies[0].source, undefined);
  });

  test('export_trades_csv vrne CSV brez BOM', async () => {
    const { call } = await connect({
      'GET /api/backtests/5/trades/export': () => ({ status: 200, body: '﻿#,sredstvo\r\n1,BTCUSDT\r\n', headers: { 'Content-Type': 'text/csv' } }),
    });
    assert.equal((await call('export_trades_csv', { id: 5 })).text, '#,sredstvo\r\n1,BTCUSDT\r\n');
  });

  test('delete_draft_backtest pošlje DELETE, 409 vrne kot isError, neveljaven id zavrne brez klica', async () => {
    const { call, backend } = await connect({
      'DELETE /api/backtests/3': () => ({ status: 200, body: { id: 3, deleted: true } }),
      'DELETE /api/backtests/4': () => ({ status: 409, body: { error: 'Izbrisati je mogoče samo osnutek' } }),
    });
    assert.equal((await call('delete_draft_backtest', { id: 0 })).isError, true);
    assert.equal(backend.calls.length, 0);
    assert.deepEqual(JSON.parse((await call('delete_draft_backtest', { id: 3 })).text), { id: 3, deleted: true });
    const conflict = await call('delete_draft_backtest', { id: 4 });
    assert.equal(conflict.isError, true);
    assert.match(conflict.text, /409: Izbrisati je mogoče samo osnutek/);
  });

  test('vir data-model vrne podatkovni model iz docs/03', async () => {
    const { client } = await connect({});
    const res = await client.readResource({ uri: 'backtester://docs/data-model' });
    const text = (res.contents[0] as { text: string }).text;
    assert.match(text, /backtests/);
  });
});

describe('odjemalec', () => {
  test('configFromEnv zahteva poverilnice in odstrani končno poševnico', () => {
    assert.throws(() => configFromEnv({}), /BACKTESTER_EMAIL/);
    assert.deepEqual(configFromEnv({ BACKTESTER_API_URL: 'http://x.test/', BACKTESTER_EMAIL: 'a@b.c', BACKTESTER_PASSWORD: 'p' }), { baseUrl: 'http://x.test', email: 'a@b.c', password: 'p' });
    assert.throws(() => configFromEnv({ BACKTESTER_API_URL: 'ftp://x', BACKTESTER_EMAIL: 'a', BACKTESTER_PASSWORD: 'b' }), /http/);
  });

  test('errorText oblikuje napake polj in splošne napake', () => {
    assert.equal(errorText(404, { error: 'Test ne obstaja' }), '404: Test ne obstaja');
    assert.equal(errorText(400, { errors: { from: 'a', to: 'b' } }), '400: from – a; to – b');
    assert.equal(errorText(500, null), '500: zahteva ni uspela');
  });

  test('compactResults odstrani posle in skrajša krivuljo', () => {
    assert.deepEqual(compactResults({ netProfit: 1, trades: [1, 2], equityCurve: [1, 2, 3, 4] }), { netProfit: 1, equityCurve: { points: 4, last: [2, 3, 4] } });
    assert.equal(compactResults(null), null);
  });
});
