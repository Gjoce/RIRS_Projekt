# 001 – Tehnični načrt

Specifikacija: [spec.md](spec.md)

## Povzetek rešitve

Nov endpoint `GET /api/backtests/:id/trades/export` vrne vse posle testa kot CSV. Posli so že shranjeni v `backtests.results -> 'trades'` (JSONB), zato sprememba sheme ni potrebna; poizvedba je enaka kot pri `GET /api/backtests/:id/trades`, le brez strani. Pretvorba v CSV je čista funkcija (enotski testi brez baze). Frontend datoteko prenese s `fetch` (piškotek seje) in jo shrani prek `Blob`, ker se nameščeni frontend (GitHub Pages) in backend (Render) nahajata na različnih domenah in navadna povezava `<a href>` ne bi poslala particioniranega piškotka seje.

## API

| Metoda | Pot | Vloga | Odgovori |
|---|---|---|---|
| GET | `/api/backtests/:id/trades/export` | trader, mentor | `200 text/csv` z `Content-Disposition: attachment; filename="test-<id>-posli.csv"`; `401` brez seje; `403` admin (napačna vloga, enako kot obstoječi `/trades`); `404` neveljaven `id`, neobstoječ ali neviden test |

Pot `/trades/export` namesto `/trades.csv`, ker usmerjevalnik pretvori pot v regularni izraz in bi bila pika v `.csv` poljuben znak.

## Baza

Brez sprememb sheme (brez nove migracije).

## Backend

- **`backend/src/tradesExport.ts`** (nov modul):
  - `toCsv(rows: (string | number)[][]): string` – RFC 4180: vejica, vrstice z `\r\n`, polje z vejico, narekovajem ali novo vrstico v narekovajih, narekovaj podvojen.
  - `tradesCsv(trades: TradeResult[]): string` – BOM (`﻿`), glava `#,sredstvo,smer,vstop,izstop,vstopna_cena,izstopna_cena,kolicina,bruto,provizija,razpon,neto`, vrstica na posel. Čas `LLLL-MM-DD UU:MM:SS` (UTC), smer `dolga`/`kratka` (kot v UI), števila zaokrožena na 8 decimalk in izpisana z `String()` (pika, brez tisočic, brez `1e-7` zapisa za majhna števila – zato `toFixed(8)` in odstranitev končnih ničel).
  - `exportTrades(pool, user, id): Promise<Result>` – validacija `id` (`/^\d{1,15}$/`), poizvedba z `viewableBy(user)` (enaka pravila kot US-06, merilo 5), razvrstitev po `entryTime` in vrstnem redu v rezultatih, odgovor z glavami `Content-Type: text/csv; charset=utf-8`, `Content-Disposition`, `Cache-Control: no-store`.
- **`backend/src/app.ts`**:
  - pot v tabeli `routes` ob `/api/backtests/:id/trades`, `guarded(['trader', 'mentor'], ...)`;
  - `send`: če je telo niz in `Content-Type` ni JSON, ga pošlje nespremenjenega (danes vsako telo gre skozi `JSON.stringify`, kar bi CSV zaprlo v narekovaje).
  - CORS: glava `Content-Disposition` ni potrebna na frontendu (ime datoteke določi frontend), zato `Access-Control-Expose-Headers` ostane nespremenjen.

## Frontend

- **`frontend/src/api.ts`**: `downloadFile(path, filename): Promise<number>` – `fetch(apiUrl(path))` z enakimi `credentials` kot ostali klici; ob `200` ustvari `Blob` URL, klikne začasno povezavo `<a download>` in URL sprosti; vrne status.
- **`frontend/src/trades.ts`**: gumb »Izvozi CSV« pod tabelo poslov (tudi ko test nima poslov). Ob `401` pokliče `onUnauthorized`, ob drugi napaki `toast('Izvoz ni uspel.')`. Med prenosom je gumb onemogočen.

## Pokritost sprejemnih kriterijev

| Kriterij | Rešitev | Test |
|---|---|---|
| 1 gumb in ime datoteke | gumb v `trades.ts`, `downloadFile(..., 'test-<id>-posli.csv')`; backend `Content-Disposition` | `trades.test.ts`: »gumb Izvozi CSV prenese datoteko test-<id>-posli.csv«; `tradesExport.test.ts` (API): glava `Content-Disposition` |
| 2 vsi posli, vrstni red, stolpci | poizvedba brez `LIMIT`, `ORDER BY entryTime`; `tradesCsv` | API: »izvoz vsebuje vseh 25 poslov po času vstopa« (več kot ena stran po 20); enotski: glava in oblika vrstice |
| 3 števila, neto, BOM | `tradesCsv` (8 decimalk, pika), BOM | enotski: »števila z decimalno piko brez tisočic«, »neto je bruto − provizija − razpon«, »datoteka se začne z BOM« |
| 4 vidnost | `viewableBy(user)`, `guarded(['trader','mentor'])` | API: lastnik 200, deljeni test drugemu trgovcu 200, zasebni tuj 404, mentor aktivnega učenca (oddan) 200, mentor pri osnutku 404, admin 403, brez seje 401, neveljaven id 404 |
| 5 test brez poslov | `tradesCsv([])` vrne BOM + glavo | enotski in API: »test brez poslov vrne samo glavo« |
| 6 samo branje | samo `SELECT`; `GET` | API: `results` po izvozu nespremenjen |
| (tehnično) CSV ni kodiran v JSON | `send` v `app.ts` | API: telo se začne z BOM in ne z narekovajem |

## Dokumentacija

- `README.md` poglavje 8: nova vrstica endpointa.
- `docs/05-uporabniske-zgodbe.md`: US-18 v tabelo zgodb in kratek opis z merili (iz `spec.md`).
- `docs/07-implementacijska-dokumentacija.md`: kratek razdelek »Izvoz poslov (CSV)«.
- `.claude/skills/add-api-endpoint/SKILL.md`: posodobi opombo o odgovorih, ki niso JSON (`send` jih po tej spremembi podpira).

## Tveganja in alternative

- **Velikost:** test na minutnih podatkih ima lahko več tisoč poslov; CSV se sestavi v pomnilniku. Pri ~100 B na vrstico je 10 000 poslov ~1 MB, kar je sprejemljivo. Pretakanje (streaming) ni potrebno.
- **Alternativa `?format=csv` na obstoječem `/trades`:** zavrnjena, ker bi mešala paginiran JSON in nepaginiran CSV v enem handlerju.
- **Alternativa izvoza samo na frontendu** (zbere vse strani prek `/trades?page=`): zavrnjena, ker bi zahtevala veliko zahtevkov in podvojeno logiko oblikovanja.
- **Podpičje za slovenski Excel:** zavrnjeno ob potrditvi speca; BOM poskrbi za pravilne šumnike.

## Popravki po pregledu

- Načrt potrjen brez popravkov (2026-12-02).
