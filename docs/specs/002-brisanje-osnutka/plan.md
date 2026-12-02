# 002 – Tehnični načrt

Specifikacija: [spec.md](spec.md)

## Povzetek rešitve

Nova metoda `DELETE` na obstoječi poti `/api/backtests/:id`. Handler v transakciji zaklene vrstico lastnega testa, preveri stanje `draft` in test izbriše; povezani zapisi (`backtest_instruments`, `status_history`, `comments`) se izbrišejo samodejno (`ON DELETE CASCADE` v migracijah 007, 010, 011), zato nova migracija ni potrebna. Frontend doda gumb z dvostopenjsko potrditvijo (`confirmButton`) med dejanja lastnika osnutka, MCP strežnik pa orodje `delete_draft_backtest`.

## API

| Metoda | Pot | Vloga | Odgovori |
|---|---|---|---|
| DELETE | `/api/backtests/:id` | trader | `200 { id, deleted: true }`; `401` brez seje; `403` mentor ali admin (`guarded(['trader'])`); `404` neveljaven `id`, neobstoječ ali tuj test (tudi deljen); `409 { error: 'Izbrisati je mogoče samo osnutek' }` za test, ki ni `draft` |

`200` z JSON telesom namesto `204`, ker `send` v `app.ts` vedno pošlje telo in ker frontend in MCP potrebujeta enoten JSON odgovor.

## Baza

Brez sprememb sheme. `previous_id` (migracija 012) nima `ON DELETE`: osnutek je lahko samo **naslednik** (ima `previous_id`), nikoli predhodnik, ker se ponovi samo test v stanju `changes_requested` – izbris osnutka zato ne krši tuje reference. Za vsak primer handler napako `23503` (foreign key) prevede v `409`.

## Backend

- **`backend/src/backtestsApi.ts`**: `deleteBacktest(pool, user, id)` ob `retestBacktest`:
  - `id` z `/^\d{1,15}$/` (sicer 404);
  - transakcija: `SELECT status FROM backtests WHERE id = $1 AND owner_id = $2 FOR UPDATE` (samo lastnik; tuj, deljen ali neobstoječ = 404; zaklep prepreči sočasno oddajo in izbris);
  - stanje ≠ `draft` → `409`; sicer `DELETE` in `200 { id, deleted: true }`.
- **`backend/src/app.ts`**: `DELETE: guarded(['trader'], ...)` na poti `/api/backtests/:id` (ob `GET`, `PUT`, `PATCH`).

## Frontend

- **`frontend/src/review.ts`**: v veji `test.status === 'draft'` (samo lastnik; tuji testi razdelka nimajo) doda `confirmButton('Izbriši test', 'Potrdi izbris', ...)`. Ob `200`: `toast('Test je izbrisan', 'success')` in `location.hash = 'backtests'`; ob `401` `onUnauthorized`; ob `409/404` sporočilo in osvežitev (kot ostala dejanja).
- Klic prek obstoječega `deleteJson` v `api.ts`.

## MCP strežnik

- **`mcp-server/src/server.ts`**: orodje `delete_draft_backtest` (`id`), `annotations: { readOnlyHint: false, destructiveHint: true }`, opis poudari, da je izbris nepovraten in samo za `draft`. Napake backenda (`409`, `404`) gredo agentu kot `isError` (skill `add-mcp-tool`).
- Veja `feature/002-brisanje-osnutka` se zato začne na veji `feature/mcp-server`; PR z MCP strežnikom se združi prvi, nato PR te funkcionalnosti vsebuje samo svoje commite.

## Pokritost sprejemnih kriterijev

| Kriterij | Rešitev | Test |
|---|---|---|
| 1 gumb, potrditev, preusmeritev | `confirmButton` v `review.ts`, toast, `#backtests` | `review.test.ts`: »osnutek ima gumb Izbriši test, izbris zahteva potrditev in preusmeri na seznam« |
| 2 samo lasten osnutek, 409 | `FOR UPDATE` + preverjanje stanja | `backtestDelete.test.ts`: »test v stanjih submitted … withdrawn vrne 409 in ostane«; `review.test.ts`: »oddan test nima gumba za izbris« |
| 3 tuj 404, mentor/admin 403, 401 | `owner_id = $2`, `guarded(['trader'])` | `backtestDelete.test.ts`: deljen tuj test 404, neobstoječ in neveljaven id 404, mentor 403, admin 403, brez seje 401 |
| 4 izbris v celoti | `DELETE` + `ON DELETE CASCADE` | `backtestDelete.test.ts`: »po izbrisu GET vrne 404, test ni v seznamu, instrumenti in zgodovina so izbrisani« |
| 5 ponovitev | brez spremembe prejšnjega testa | `backtestDelete.test.ts`: »izbris ponovitve ohrani prejšnji test in ga je mogoče znova ponoviti« |
| 6 MCP | `delete_draft_backtest` | `mcp-server/src/server.test.ts`: orodje je destruktivno, pošlje `DELETE`, 409 vrne kot `isError`; ročni preizkus prek MCP z lokalnim backendom |

## Dokumentacija

- `README.md` pogl. 8: `DELETE /backtests/:id`.
- `docs/05-uporabniske-zgodbe.md`: US-19 v tabelo in opis z merili.
- `docs/07-implementacijska-dokumentacija.md`: kratek razdelek o izbrisu osnutka.
- `mcp-server/README.md`: orodje v tabeli.

## Tveganja in alternative

- **Mehko brisanje** (stolpec `deleted_at`): zavrnjeno – zahteva migracijo in filtre v vseh poizvedbah, koš je izven obsega.
- **Brisanje tudi `withdrawn`**: zavrnjeno ob potrditvi speca (sledljivost oddaje).
- **Sočasna oddaja in izbris**: zaklep vrstice (`FOR UPDATE`), enako kot pri oddaji v `backtestReview.ts`.

## Popravki po pregledu

- Načrt potrjen brez popravkov (2026-12-03).

## Popravki med implementacijo

- Načrt ni predvidel, da dva obstoječa testa (`backtestsApi.test.ts`, `backtestAccess.test.ts`) preverjata staro pravilo »DELETE testa vrne 405«. Ker US-19 to pravilo namerno spremeni, sta posodobljena: trgovec za neobstoječ test dobi `404`, mentor ob izbrisu `403`.
