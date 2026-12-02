import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { TradeResult } from './simulation.ts';
import { CSV_HEADER, formatNumber, formatTime, toCsv, tradesCsv } from './tradesExport.ts';

const trade = (overrides: Partial<TradeResult> = {}): TradeResult => ({
  ticker: 'BTCUSDT',
  side: 'long',
  entryTime: Date.UTC(2025, 0, 2, 9, 30, 0),
  exitTime: Date.UTC(2025, 0, 2, 14, 5, 59),
  entryPrice: 94000.5,
  exitPrice: 95250.25,
  quantity: 0.01,
  grossProfit: 12.4975,
  commission: 1.8925075,
  spreadCost: 0.5,
  netProfit: 10.1049925,
  ...overrides,
});
const lines = (csv: string) => csv.replace(/^﻿/, '').split('\r\n').filter(Boolean);

describe('toCsv', () => {
  test('polja loči z vejico in vrstice zaključi z CRLF', () => {
    assert.equal(toCsv([['a', 1], ['b', 2]]), 'a,1\r\nb,2\r\n');
  });

  test('polje z vejico, narekovajem ali novo vrstico je v narekovajih, narekovaj je podvojen', () => {
    assert.equal(toCsv([['a,b', 'c"d', 'e\nf', 'navadno']]), '"a,b","c""d","e\nf",navadno\r\n');
  });
});

describe('formatNumber', () => {
  test('decimalna pika, brez ločil tisočic in brez končnih ničel', () => {
    assert.equal(formatNumber(1234567.5), '1234567.5');
    assert.equal(formatNumber(42), '42');
  });

  test('majhna števila brez eksponentnega zapisa, zaokrožena na 8 decimalk', () => {
    assert.equal(formatNumber(0.0000001), '0.0000001');
    assert.equal(formatNumber(0.1 + 0.2), '0.3');
    assert.equal(formatNumber(-0.000000001), '0');
  });
});

describe('tradesCsv', () => {
  test('datoteka se začne z BOM in ima glavo s stolpci iz specifikacije', () => {
    const csv = tradesCsv([]);
    assert.ok(csv.startsWith('﻿'));
    assert.deepEqual(lines(csv), [CSV_HEADER.join(',')]);
    assert.equal(CSV_HEADER.join(','), '#,sredstvo,smer,vstop,izstop,vstopna_cena,izstopna_cena,kolicina,bruto,provizija,razpon,neto');
  });

  test('vrstica posla: zaporedna številka, slovenska smer, čas v UTC in števila s piko', () => {
    const [, row] = lines(tradesCsv([trade(), trade({ side: 'short', ticker: 'EURUSD' })]));
    assert.equal(row, '1,BTCUSDT,dolga,2025-01-02 09:30:00,2025-01-02 14:05:59,94000.5,95250.25,0.01,12.4975,1.8925075,0.5,10.1049925');
    assert.match(lines(tradesCsv([trade(), trade({ side: 'short', ticker: 'EURUSD' })]))[2]!, /^2,EURUSD,kratka,/);
  });

  test('neto je bruto − provizija − razpon v vsaki vrstici', () => {
    const csv = tradesCsv([trade(), trade({ grossProfit: -5, commission: 0.25, spreadCost: 0.1, netProfit: -5.35 })]);
    for (const row of lines(csv).slice(1)) {
      const [gross, commission, spread, net] = row.split(',').slice(8).map(Number);
      assert.ok(Math.abs(gross! - commission! - spread! - net!) < 1e-7, row);
    }
  });

  test('formatTime vrne čas v UTC ne glede na lokalni pas', () => {
    assert.equal(formatTime(0), '1970-01-01 00:00:00');
  });
});
