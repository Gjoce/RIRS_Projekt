import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadFile } from './api';
import { exportButton, renderTrades } from './trades';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const page = (total: number) =>
  new Response(JSON.stringify({ page: 1, pages: 1, total, trades: total ? [{ ticker: 'BTCUSDT', side: 'long', entryTime: 0, exitTime: 60_000, netProfit: 1.5 }] : [] }), { status: 200 });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('downloadFile', () => {
  it('ob 200 shrani datoteko z danim imenom in sprosti Blob URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('a,b\r\n', { status: 200 })));
    const create = vi.fn().mockReturnValue('blob:test');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('test-7-posli.csv');
      expect(this.href).toBe('blob:test');
    });
    expect(await downloadFile('/api/backtests/7/trades/export', 'test-7-posli.csv')).toBe(200);
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith('blob:test');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('ob napaki ne shrani ničesar in vrne status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":"Test ne obstaja"}', { status: 404 })));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click');
    expect(await downloadFile('/api/backtests/7/trades/export', 'x.csv')).toBe(404);
    expect(click).not.toHaveBeenCalled();
  });
});

describe('gumb Izvozi CSV', () => {
  it('je viden pri testu s posli in pri testu brez poslov', async () => {
    for (const total of [1, 0]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(page(total)));
      const box = document.createElement('div');
      await renderTrades(box, 3, vi.fn());
      const labels = [...box.querySelectorAll('button')].map((b) => b.textContent);
      expect(labels).toContain('Izvozi CSV');
    }
  });

  it('klik zahteva izvoz testa in ob 401 pokliče onUnauthorized', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    const onUnauthorized = vi.fn();
    const button = exportButton(12, onUnauthorized);
    button.click();
    await flush();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/backtests/12/trades/export');
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(false);
  });
});
