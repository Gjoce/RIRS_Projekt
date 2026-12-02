import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderReview, type ReviewState } from './review';

afterEach(() => {
  vi.unstubAllGlobals();
  location.hash = '';
  document.body.replaceChildren();
});

const state = (status: string): ReviewState => ({ id: 7, status, reviewer: null, history: [] });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Lažni API: povezave z mentorjem in izbris; beleži metode in poti.
function stubApi(deleteStatus = 200) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    if (url === '/api/mentor-links') return json([]);
    if (method === 'DELETE') return deleteStatus === 200 ? json({ id: 7, deleted: true }) : json({ error: 'Izbrisati je mogoče samo osnutek' }, deleteStatus);
    return json({ error: 'Not found' }, 404);
  }));
  return calls;
}
const buttons = (box: HTMLElement) => [...box.querySelectorAll('button')];
const byText = (box: HTMLElement, text: string) => buttons(box).find((b) => b.textContent === text);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('izbris osnutka', () => {
  it('osnutek ima gumb Izbriši test; izbris zahteva potrditev in preusmeri na seznam testov', async () => {
    const calls = stubApi();
    const box = document.createElement('div');
    await renderReview(box, state('draft'), vi.fn(), vi.fn());
    byText(box, 'Izbriši test')!.click();
    expect(calls.some((c) => c.startsWith('DELETE'))).toBe(false);
    byText(box, 'Potrdi izbris')!.click();
    await flush();
    expect(calls).toContain('DELETE /api/backtests/7');
    expect(location.hash).toBe('#backtests');
    expect(document.body.textContent).toContain('Test je izbrisan');
  });

  it('oddan test nima gumba za izbris', async () => {
    stubApi();
    const box = document.createElement('div');
    await renderReview(box, state('submitted'), vi.fn(), vi.fn());
    expect(byText(box, 'Izbriši test')).toBeUndefined();
  });

  it('ob 409 prikaže sporočilo strežnika in ne preusmeri', async () => {
    stubApi(409);
    const box = document.createElement('div');
    await renderReview(box, state('draft'), vi.fn(), vi.fn());
    byText(box, 'Izbriši test')!.click();
    byText(box, 'Potrdi izbris')!.click();
    await flush();
    expect(box.textContent).toContain('Izbrisati je mogoče samo osnutek');
    expect(location.hash).toBe('');
  });
});
