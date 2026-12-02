// Odjemalec za REST API backenda. Prijavi se z ločenim agentnim računom prek obstoječe prijave
// (POST /api/auth/login) in hrani piškotek seje. Ob 401 (potekla seja, 1 h) se enkrat znova prijavi.

export interface ClientConfig {
  baseUrl: string; // npr. http://localhost:18080 ali https://backtester-api-wndr.onrender.com (brez /api)
  email: string;
  password: string;
  fetch?: typeof fetch; // za teste
}

export interface ApiResult {
  status: number;
  data: unknown;
  text: string;
}

// Napaka API-ja s sporočilom strežnika ({ error } ali { errors: { polje: sporočilo } }).
export class ApiError extends Error {
  readonly status: number;
  readonly details: unknown;
  constructor(status: number, message: string, details: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorText(status: number, data: unknown): string {
  if (data && typeof data === 'object') {
    if ('error' in data && typeof data.error === 'string') return `${status}: ${data.error}`;
    if ('errors' in data && data.errors && typeof data.errors === 'object') {
      return `${status}: ${Object.entries(data.errors).map(([field, message]) => `${field} – ${String(message)}`).join('; ')}`;
    }
  }
  return `${status}: zahteva ni uspela`;
}

// Prebere nastavitve iz okoljskih spremenljivk; poverilnice niso nikoli v repozitoriju.
export function configFromEnv(env: NodeJS.ProcessEnv = process.env): ClientConfig {
  const baseUrl = (env.BACKTESTER_API_URL ?? 'http://localhost:18080').replace(/\/+$/, '');
  const email = env.BACKTESTER_EMAIL ?? '';
  const password = env.BACKTESTER_PASSWORD ?? '';
  if (!email || !password) throw new Error('Nastavite BACKTESTER_EMAIL in BACKTESTER_PASSWORD (agentni račun, glej mcp-server/README.md).');
  if (!/^https?:\/\//.test(baseUrl)) throw new Error('BACKTESTER_API_URL mora biti http(s) naslov.');
  return { baseUrl, email, password };
}

export class BacktesterClient {
  private readonly config: ClientConfig;
  private readonly fetchFn: typeof fetch;
  private cookie: string | null = null;

  constructor(config: ClientConfig) {
    this.config = config;
    this.fetchFn = config.fetch ?? fetch;
  }

  private async login(): Promise<void> {
    const res = await this.fetchFn(`${this.config.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: this.config.email, password: this.config.password }),
    });
    const data = await res.json().catch(() => null);
    if (res.status !== 200) throw new ApiError(res.status, `Prijava agentnega računa ni uspela (${errorText(res.status, data)})`, data);
    const setCookie = res.headers.get('set-cookie');
    if (!setCookie) throw new ApiError(500, 'Backend ob prijavi ni vrnil piškotka seje', null);
    this.cookie = setCookie.split(';')[0]!;
  }

  // Pošlje zahtevek; ob 401 se enkrat znova prijavi in ponovi.
  async request(method: string, path: string, body?: unknown): Promise<ApiResult> {
    if (!this.cookie) await this.login();
    let res = await this.send(method, path, body);
    if (res.status === 401) {
      await this.login();
      res = await this.send(method, path, body);
    }
    return res;
  }

  private async send(method: string, path: string, body?: unknown): Promise<ApiResult> {
    const res = await this.fetchFn(`${this.config.baseUrl}${path}`, {
      method,
      headers: { Cookie: this.cookie ?? '', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null; // npr. CSV
    }
    return { status: res.status, data, text };
  }

  // Zahtevek, ki mora uspeti z enim od pričakovanih statusov; sicer ApiError s sporočilom strežnika.
  async expect(method: string, path: string, ok: number[], body?: unknown): Promise<ApiResult> {
    const res = await this.request(method, path, body);
    if (!ok.includes(res.status)) throw new ApiError(res.status, errorText(res.status, res.data), res.data);
    return res;
  }
}
