export interface ApiResponse {
  status: number;
  data: unknown;
}

// Naslov backenda (npr. https://backtester-api.onrender.com). Prazen pomeni isti izvor (nginx proxy v Docker Compose).
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export const apiUrl = (path: string, base = API_BASE): string => `${base}${path}`;

async function request(method: string, path: string, body?: unknown): Promise<ApiResponse> {
  const res = await fetch(apiUrl(path), {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: API_BASE ? 'include' : 'same-origin', // piškotek seje tudi, ko je backend na drugi domeni
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

export const getJson = (path: string) => request('GET', path);
export const postJson = (path: string, body: unknown = {}) => request('POST', path, body);
export const putJson = (path: string, body: unknown) => request('PUT', path, body);
export const patchJson = (path: string, body: unknown) => request('PATCH', path, body);
export const deleteJson = (path: string) => request('DELETE', path);

// Prenos datoteke (npr. CSV izvoz) s piškotkom seje. Navadna povezava <a href> ne bi delovala, ko je backend na
// drugi domeni (particioniran piškotek), zato datoteko preberemo s fetch in jo shranimo prek Blob URL.
// Vrne status odgovora; datoteka se shrani samo ob 200.
export async function downloadFile(path: string, filename: string): Promise<number> {
  const res = await fetch(apiUrl(path), { credentials: API_BASE ? 'include' : 'same-origin' });
  if (res.status !== 200) return res.status;
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return res.status;
}

// Sporočilo o napaki iz odgovora strežnika ({ error }) ali podano nadomestno besedilo.
export function errorMessage(data: unknown, fallback: string): string {
  return data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : fallback;
}
