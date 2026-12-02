import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { ApiError, type BacktesterClient } from './client.ts';

// MCP strežnik za Backtesting-Tool: orodja in viri kličejo obstoječi REST API backenda (vloga trader).

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'] as const;
const STATUSES = ['draft', 'submitted', 'in_review', 'changes_requested', 'approved', 'withdrawn'] as const;
const DATA_MODEL = new URL('../../docs/03-podatkovni-model.md', import.meta.url);
const MAX_TEXT = 60_000; // odgovor orodja ne sme preplaviti konteksta agenta

const ok = (value: unknown): CallToolResult => {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: 'text', text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n… (skrajšano)` : text }] };
};
const fail = (message: string): CallToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

// Napake API-ja vrne agentu kot rezultat z isError (agent lahko popravi argumente), ne kot izjemo protokola.
const guard =
  <A>(fn: (args: A) => Promise<CallToolResult>) =>
  async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (err) {
      if (err instanceof ApiError) return fail(`Napaka backenda ${err.message}`);
      return fail(`Napaka: ${(err as Error).message}`);
    }
  };

// Krivulja vrednosti računa ima lahko tisoče točk; agentu vrnemo število točk in zadnjih nekaj.
export function compactResults(results: unknown): unknown {
  if (!results || typeof results !== 'object') return results;
  const { equityCurve, trades: _trades, ...rest } = results as Record<string, unknown>;
  if (!Array.isArray(equityCurve)) return rest;
  return { ...rest, equityCurve: { points: equityCurve.length, last: equityCurve.slice(-3) } };
}

const isValidDate = (value: string) => DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

export function createServer(client: BacktesterClient): McpServer {
  const server = new McpServer({ name: 'backtester', version: '1.0.0' });

  server.registerTool(
    'list_reference_data',
    {
      title: 'Referenčni podatki',
      description:
        'Vrne podatke, potrebne za zagon testa: sredstva (instruments) z razponom zgodovinskih podatkov (data_from, data_to), borze (venues) s provizijami, načrte financiranih računov (prop_plans) in strategije (strategies). Pred run_backtest pokliči to orodje, da izbereš veljavne vrednosti.',
      inputSchema: {
        kind: z.enum(['all', 'instruments', 'venues', 'prop_plans', 'strategies']).default('all').describe('Katere podatke vrniti'),
        only_with_data: z.boolean().default(true).describe('Pri sredstvih vrni samo tista, ki imajo cenovne podatke'),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ kind, only_with_data }) => {
      const wanted = (k: string) => kind === 'all' || kind === k;
      const out: Record<string, unknown> = {};
      if (wanted('instruments')) {
        const rows = (await client.expect('GET', '/api/instruments', [200])).data as { candles: number }[];
        out.instruments = only_with_data ? rows.filter((r) => r.candles > 0) : rows;
      }
      if (wanted('venues')) out.venues = (await client.expect('GET', '/api/venues', [200])).data;
      if (wanted('prop_plans')) out.prop_plans = (await client.expect('GET', '/api/prop-plans', [200])).data;
      if (wanted('strategies')) {
        const rows = (await client.expect('GET', '/api/strategies', [200])).data as Record<string, unknown>[];
        out.strategies = rows.map(({ id, name, description, author, visibility, system, mine }) => ({ id, name, description, author, visibility, system, mine }));
      }
      return ok(out);
    }),
  );

  server.registerTool(
    'list_backtests',
    {
      title: 'Seznam testov',
      description: 'Vrne teste agentnega računa (scope "mine") ali teste, ki so jih drugi delili (scope "shared"), z osnovnimi metrikami. Najnovejši so prvi.',
      inputSchema: {
        scope: z.enum(['mine', 'shared']).default('mine'),
        status: z.enum(STATUSES).optional().describe('Samo testi v tem stanju'),
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ scope, status, limit }) => {
      const rows = (await client.expect('GET', `/api/backtests?scope=${scope}`, [200])).data as { status: string }[];
      const filtered = status ? rows.filter((r) => r.status === status) : rows;
      return ok({ total: filtered.length, backtests: filtered.slice(0, limit) });
    }),
  );

  server.registerTool(
    'get_backtest',
    {
      title: 'Rezultat testa',
      description: 'Vrne nastavitve in rezultate testa (metrike, stroški, pravila financiranega računa, zgodovina stanj). Z include_trades doda eno stran poslov (20 na stran).',
      inputSchema: {
        id: z.number().int().positive().describe('ID testa'),
        include_trades: z.boolean().default(false),
        trades_page: z.number().int().min(1).default(1),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ id, include_trades, trades_page }) => {
      const backtest = (await client.expect('GET', `/api/backtests/${id}`, [200])).data as Record<string, unknown>;
      backtest.results = compactResults(backtest.results);
      if (include_trades) backtest.trades = (await client.expect('GET', `/api/backtests/${id}/trades?page=${trades_page}`, [200])).data;
      return ok(backtest);
    }),
  );

  server.registerTool(
    'export_trades_csv',
    {
      title: 'Izvoz poslov v CSV',
      description: 'Vrne vse posle testa kot CSV (stolpci #, sredstvo, smer, vstop, izstop, cene, količina, bruto, provizija, razpon, neto). Primerno za analizo vseh poslov naenkrat.',
      inputSchema: { id: z.number().int().positive().describe('ID testa') },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ id }) => ok((await client.expect('GET', `/api/backtests/${id}/trades/export`, [200])).text.replace(/^﻿/, ''))),
  );

  server.registerTool(
    'run_backtest',
    {
      title: 'Zaženi test',
      description:
        'Zažene nov test (stanje draft) z izbrano strategijo, sredstvi, borzo in obdobjem ter vrne rezultat. Veljavne vrednosti dobiš z list_reference_data; obdobje mora biti znotraj data_from/data_to izbranih sredstev. Borze s pay_spread=true potrebujejo podatek o razponu za sredstvo in leto (sicer napaka 422); za test brez stroškov uporabi venue_id "gross". Izračun lahko traja do nekaj minut.',
      inputSchema: {
        strategy_id: z.number().int().positive(),
        instruments: z.array(z.string().min(1)).min(1).max(30).describe('Tickerji, npr. ["BTCUSDT"]'),
        venue_id: z.string().min(1).describe('ID borze, npr. "gross" (brez stroškov) ali "weex-spot"'),
        from: z.string().regex(DATE).describe('Začetek obdobja, LLLL-MM-DD'),
        to: z.string().regex(DATE).describe('Konec obdobja, LLLL-MM-DD (po from)'),
        timeframe: z.enum(TIMEFRAMES).default('1d').describe('Dolžina svečke, ki jo dobi strategija'),
        initial_capital: z.number().min(100).max(1_000_000_000).optional(),
        prop_plan_id: z.string().min(1).optional().describe('ID načrta financiranega računa (neobvezno)'),
        params: z.record(z.string(), z.unknown()).optional().describe('Parametri strategije, ki prepišejo privzete'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(async (args) => {
      if (!isValidDate(args.from) || !isValidDate(args.to)) return fail('Neveljaven datum: uporabi LLLL-MM-DD z obstoječim dnem.');
      if (args.from >= args.to) return fail('Datum »from« mora biti pred datumom »to«.');
      const created = (await client.expect('POST', '/api/backtests', [201], args)).data as Record<string, unknown>;
      const { id, status, strategy_name, instruments, venue_id, from, to, challenge_passed, results } = created;
      return ok({ id, status, strategy_name, instruments, venue_id, from, to, challenge_passed, results: compactResults(results) });
    }),
  );

  server.registerTool(
    'submit_backtest',
    {
      title: 'Oddaj test mentorju',
      description: 'Odda lasten test v stanju draft mentorju v pregled (draft -> submitted). Agentni račun mora imeti aktivnega mentorja.',
      inputSchema: { id: z.number().int().positive().describe('ID testa v stanju draft') },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guard(async ({ id }) => {
      const res = (await client.expect('POST', `/api/backtests/${id}/submit`, [200])).data as Record<string, unknown>;
      return ok({ id: res.id ?? id, status: res.status, reviewer: res.reviewer ?? null });
    }),
  );

  server.registerTool(
    'delete_draft_backtest',
    {
      title: 'Izbriši osnutek testa',
      description:
        'Nepovratno izbriše lasten test v stanju draft (skupaj s posli in zgodovino). Testov v drugih stanjih ni mogoče izbrisati (409). Pred izbrisom preveri stanje z get_backtest ali list_backtests in izbris potrdi z uporabnikom.',
      inputSchema: { id: z.number().int().positive().describe('ID lastnega testa v stanju draft') },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
    },
    guard(async ({ id }) => ok((await client.expect('DELETE', `/api/backtests/${id}`, [200])).data)),
  );

  server.registerResource(
    'data-model',
    'backtester://docs/data-model',
    {
      title: 'Podatkovni model',
      description: 'Tabele, stolpci in relacije aplikacije (users, strategies, backtests, mentor_links, comments, instruments, venues, prop_plans ...). Preberi pred delom s testi ali pred spremembo sheme.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await readFile(DATA_MODEL, 'utf8') }] }),
  );

  server.registerResource(
    'available-data',
    'backtester://reference/available-data',
    {
      title: 'Razpoložljivi cenovni podatki',
      description: 'Sredstva s cenovnimi podatki (ticker, razred, data_from, data_to, število svečk) in borze; sproti iz backenda. Določa, katera obdobja lahko testiraš.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const instruments = ((await client.expect('GET', '/api/instruments', [200])).data as { candles: number }[]).filter((r) => r.candles > 0);
      const venues = (await client.expect('GET', '/api/venues', [200])).data;
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify({ instruments, venues }, null, 2) }] };
    },
  );

  return server;
}
