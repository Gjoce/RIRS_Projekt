import type { Pool } from 'pg';
import type { Result, User } from './auth.ts';
import { viewableBy } from './backtestsApi.ts';
import type { TradeResult } from './simulation.ts';

// Izvoz vseh poslov testa v CSV (US-18, docs/specs/001-izvoz-poslov-csv). Smejo ga isti uporabniki, ki smejo
// videti rezultate testa (US-06, merilo 5); za vse ostale je test neobstoječ (404, P1). Samo branje.

const NOT_FOUND: Result = { status: 404, body: { error: 'Test ne obstaja' } };
const BOM = '﻿'; // Excel z BOM pravilno prebere UTF-8 (šumniki)

export const CSV_HEADER = ['#', 'sredstvo', 'smer', 'vstop', 'izstop', 'vstopna_cena', 'izstopna_cena', 'kolicina', 'bruto', 'provizija', 'razpon', 'neto'];
const SIDE_LABELS: Record<TradeResult['side'], string> = { long: 'dolga', short: 'kratka' };

// Polje po RFC 4180: v narekovajih, če vsebuje vejico, narekovaj ali novo vrstico; narekovaj se podvoji.
const field = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(field).join(',') + '\r\n').join('');
}

// Število z decimalno piko, brez ločil tisočic in brez eksponentnega zapisa; zaokroženo na 8 decimalk.
export function formatNumber(value: number): string {
  const text = value.toFixed(8).replace(/\.?0+$/, '');
  return text === '-0' ? '0' : text;
}

// Čas v UTC kot »LLLL-MM-DD UU:MM:SS«.
export const formatTime = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

export function tradesCsv(trades: TradeResult[]): string {
  const rows = trades.map((t, i) => [
    i + 1,
    t.ticker,
    SIDE_LABELS[t.side] ?? t.side,
    formatTime(t.entryTime),
    formatTime(t.exitTime),
    formatNumber(t.entryPrice),
    formatNumber(t.exitPrice),
    formatNumber(t.quantity),
    formatNumber(t.grossProfit),
    formatNumber(t.commission),
    formatNumber(t.spreadCost),
    formatNumber(t.netProfit),
  ]);
  return BOM + toCsv([CSV_HEADER, ...rows]);
}

// GET /api/backtests/:id/trades/export – vsi posli po času vstopa (enak vrstni red kot /trades, brez strani).
export async function exportTrades(pool: Pool, user: User, id: string): Promise<Result> {
  if (!/^\d{1,15}$/.test(id)) return NOT_FOUND;
  const { rows } = await pool.query(
    `SELECT ARRAY(SELECT x.t FROM jsonb_array_elements(COALESCE(b.results -> 'trades', '[]'::jsonb)) WITH ORDINALITY AS x(t, n)
                  ORDER BY (x.t ->> 'entryTime')::bigint, x.n) AS trades
     FROM backtests b WHERE b.id = $1 AND ${viewableBy(user)}`,
    [id, user.id],
  );
  if (!rows[0]) return NOT_FOUND;
  return {
    status: 200,
    body: tradesCsv(rows[0].trades as TradeResult[]),
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="test-${id}-posli.csv"`,
      'Cache-Control': 'no-store',
    },
  };
}
