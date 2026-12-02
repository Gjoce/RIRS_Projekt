---
name: add-mcp-tool
description: Dodajanje orodja (tool) ali vira (resource) v MCP strežnik mcp-server/, ki agentom omogoča uporabo Backtesting-Tool prek REST API. Uporabi, ko naj bo nov ali obstoječ endpoint dosegljiv agentu, ali ko uporabnik prosi za novo MCP orodje ali vir.
---

# Novo MCP orodje ali vir

Strežnik je v `mcp-server/src/server.ts` (`createServer`), odjemalec API v `client.ts`. Orodja nikoli ne dostopajo do baze; kličejo samo obstoječe endpointe backenda (če endpoint manjka, ga najprej dodaj s skillom `add-api-endpoint`).

## Koraki

1. **Endpoint**: poišči ga v `README.md` (poglavje 8) in preveri vloge. Agentni račun ima vlogo `trader`; orodja za druge vloge ne dodajaj.
2. **Ime in vrsta**: ime v `snake_case`, glagol + predmet (`get_backtest`, `run_backtest`). Branje: `annotations: { readOnlyHint: true }`; pisanje: `readOnlyHint: false` in `destructiveHint` (`true`, če briše ali nepovratno spremeni).
3. **Opis** (angleški izraz v imenu, opis v slovenščini, 1–3 stavki): kaj vrne, kdaj ga uporabiti, katero orodje pokličeš prej (npr. »veljavne vrednosti dobiš z list_reference_data«) in znane pasti (npr. 422 pri borzah s `pay_spread`). Agent izbira orodja samo po opisu.
4. **Shema** `inputSchema` z `zod`: tipi, meje (`.int().positive()`, `.min()/.max()`), `z.enum` za znane vrednosti, `.default()` za neobvezne, `.describe()` za vsako manj očitno polje. Preverjanja med polji (npr. `from` < `to`) naredi v handlerju in vrni `fail('…')` **pred** klicem API-ja.
5. **Handler**: ovij z `guard(...)`, kliči `client.expect(metoda, pot, [pričakovani statusi], telo)`, vrni `ok(vrednost)`. Napake backenda `guard` vrne kot `isError` s sporočilom strežnika. Velike odgovore skrajšaj (glej `compactResults`), ker zasedajo kontekst agenta.
6. **Vir** (`registerResource`): stabilen URI `backtester://<področje>/<ime>`, `mimeType`, opis, kdaj ga prebrati. Statična vsebina iz `docs/`, dinamična iz API-ja.
7. **Testi** v `mcp-server/src/server.test.ts` (lažen backend `fakeBackend`, `connect`): orodje je na seznamu z opisom, pravilen zahtevek (metoda, pot, telo), zavrnjen neveljaven vnos **brez** klica backenda, napaka backenda kot `isError`.
8. **Dokumentacija**: tabela orodij/virov v `mcp-server/README.md`.
9. **Preveri**: v `mcp-server/` `npm run lint`, `npm run typecheck`, `npm test`; z delujočim backendom še `npm run smoke`.
