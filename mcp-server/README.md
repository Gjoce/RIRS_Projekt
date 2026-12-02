# MCP strežnik za Backtesting-Tool

MCP strežnik, prek katerega kodirni agent (Claude Code, Codex ...) **uporablja** aplikacijo: pregleda razpoložljive podatke, zažene test strategije, prebere rezultate in posle ter test odda mentorju ali izbriše osnutek. Strežnik ne dostopa do baze; kliče obstoječi REST API backenda (`/api/...`) z ločenim agentnim računom, zato zanj veljajo ista pravila vlog in vidnosti kot za uporabnika v brskalniku.

- SDK: uradni [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) 1.32 (TypeScript), validacija z `zod`
- Transport: stdio (agent strežnik zažene sam), Node.js ≥ 22.18 (TypeScript se izvaja neposredno, brez prevajanja)
- Koda: `src/client.ts` (prijava, piškotek seje, ponovna prijava ob 401), `src/server.ts` (orodja in viri), `src/main.ts` (zagon)

## Agentni račun in poverilnice

Strežnik se prijavi prek obstoječe prijave (`POST /api/auth/login`) z **ločenim uporabniškim računom z vlogo trader**, ne z računom človeka. Ustvariš ga z registracijo v aplikaciji (`#registracija`, vloga Trgovec) ali kot administrator v zavihku Uporabniki, npr. `mcp.agent@example.com`. Če naj agent teste oddaja mentorju, mentor tega trgovca povabi in agentni račun vabilo sprejme.

Poverilnice so samo v okoljskih spremenljivkah, nikoli v repozitoriju:

| Spremenljivka | Pomen | Privzeto |
|---|---|---|
| `BACKTESTER_API_URL` | naslov backenda brez `/api` (lokalno `http://localhost:18080`, nameščeno `https://backtester-api-wndr.onrender.com`) | `http://localhost:18080` |
| `BACKTESTER_EMAIL` | e-naslov agentnega računa | – (obvezno) |
| `BACKTESTER_PASSWORD` | geslo agentnega računa | – (obvezno) |

Najlažje: `cp .env.example .env` v mapi `mcp-server/` in vpiši vrednosti. Datoteka `mcp-server/.env` je v `.gitignore`, agentu pa je branje `.env` prepovedano v `.claude/settings.json`. Spremenljivke iz okolja imajo prednost pred `.env`.

## Zagon

```bash
cd mcp-server
npm ci
cp .env.example .env        # vpiši BACKTESTER_EMAIL in BACKTESTER_PASSWORD
npm run smoke               # zažene strežnik prek stdio, izpiše orodja in vire, pokliče list_reference_data
npm start                   # strežnik na stdio (običajno ga zažene agent sam)
```

Preverjanje: `npm run lint`, `npm run typecheck`, `npm test` (12 testov; MCP odjemalec v pomnilniku in lažen backend, brez baze in omrežja).

## Konfiguracija agenta

Strežnik je že v `.mcp.json` v korenu repozitorija (velja za Claude Code):

```json
"backtester": {
  "type": "stdio",
  "command": "node",
  "args": ["--env-file-if-exists=mcp-server/.env", "mcp-server/src/main.ts"]
}
```

Claude Code ob zagonu v korenu repozitorija vpraša za odobritev projektnih MCP strežnikov; stanje preveriš z `/mcp` (strežnik `backtester` mora biti `connected`). Pred tem enkrat poženi `npm ci` v `mcp-server/`.

## Orodja

| Orodje | Vrsta | Argumenti | Kliče |
|---|---|---|---|
| `list_reference_data` | branje | `kind`: `all` \| `instruments` \| `venues` \| `prop_plans` \| `strategies`; `only_with_data` (bool) | `GET /api/instruments`, `/venues`, `/prop-plans`, `/strategies` |
| `list_backtests` | branje | `scope`: `mine` \| `shared`; `status` (neobvezno); `limit` 1–100 | `GET /api/backtests?scope=` |
| `get_backtest` | branje | `id` (pozitivno celo število); `include_trades` (bool); `trades_page` ≥ 1 | `GET /api/backtests/:id`, `/trades?page=` |
| `export_trades_csv` | branje | `id` | `GET /api/backtests/:id/trades/export` |
| `run_backtest` | **pisanje** | `strategy_id`, `instruments` (1–30 tickerjev), `venue_id`, `from`, `to` (`LLLL-MM-DD`, `from` < `to`), `timeframe` (`1m` … `1d`, privzeto `1d`), `initial_capital` (100–10⁹), `prop_plan_id`, `params` | `POST /api/backtests` |
| `submit_backtest` | **pisanje** | `id` testa v stanju `draft` | `POST /api/backtests/:id/submit` |
| `delete_draft_backtest` | **pisanje, destruktivno** | `id` lastnega testa v stanju `draft` | `DELETE /api/backtests/:id` (US-19) |

Validacija: vsi argumenti imajo `zod` shemo (tipi, meje, oblika datuma, dovoljene vrednosti); `run_backtest` dodatno preveri, da datum obstaja in da je `from` pred `to`, **preden** pokliče backend. Napake backenda (npr. `400` z napakami polj, `409` napačno stanje, `422` napaka strategije) strežnik vrne kot rezultat z `isError: true` in sporočilom strežnika, da jih agent lahko popravi. Odgovori so skrajšani za kontekst agenta (krivulja kapitala: število točk in zadnje 3, posli po straneh).

Orodja imajo MCP oznake `readOnlyHint` (branje) oziroma `readOnlyHint: false` (pisanje; `delete_draft_backtest` še `destructiveHint: true`), zato jih odjemalec lahko obravnava različno (npr. pred pisanjem vpraša).

## Viri

| URI | Vsebina |
|---|---|
| `backtester://docs/data-model` | podatkovni model (`docs/03-podatkovni-model.md`): tabele, stolpci, relacije, pravila vidnosti |
| `backtester://reference/available-data` | sproti iz backenda: sredstva s cenovnimi podatki (razpon `data_from`–`data_to`, število svečk) in borze s stroški |

## Primer uporabe z agentom

Pozivi v Claude Code (v korenu repozitorija, strežnik `backtester` povezan):

> Z MCP strežnikom backtester preveri, katera sredstva imajo podatke, zaženi test strategije »Nakup in zadrži« na BTCUSDT za marec 2025 na borzi s provizijami, nato mi povzemi rezultat in posle.

Agent pri tem izvede več klicev orodij, npr. (dejanski potek na lokalnem backendu, 2. 12. 2026):

1. `list_reference_data { kind: "all" }` → BTCUSDT ima podatke 2025-01-01 … 2025-12-31; strategija #1 »Nakup in zadrži«; borze `gross`, `mt5-raw`, `weex-futures` …
2. `run_backtest { strategy_id: 1, instruments: ["BTCUSDT"], venue_id: "weex-futures", from: "2025-03-01", to: "2025-03-31", timeframe: "1h" }` → test #1 (`draft`), neto −224,27, donosnost −2,24 %, provizija 10,88, 1 posel.
3. `get_backtest { id: 1, include_trades: true }` → nastavitve, metrike in posli.
4. `export_trades_csv { id: 1 }` → `1,BTCUSDT,dolga,2025-03-01 00:00:00,2025-03-31 23:00:00,84349.95,82550.01,…,-224.27221095`.
5. `submit_backtest { id: 1 }` → `isError`: »409: Test lahko oddate šele, ko imate aktivnega mentorja« (agent to sporoči uporabniku).

Napačni argumenti se ustavijo že v strežniku, npr. `run_backtest` z `from` za `to` vrne »Datum »from« mora biti pred datumom »to««, z borzo `mt5-raw` (plača razpon) pa backend vrne 422, ker za BTCUSDT 2025 ni podatka o razponu; agent nato izbere drugo borzo.
