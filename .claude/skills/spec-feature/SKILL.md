---
name: spec-feature
description: Razvoj nove funkcionalnosti po specifikacijskem toku (spec.md -> plan.md -> tasks.md -> implementacija) v docs/specs/NNN-ime/. Uporabi, ko uporabnik želi novo uporabniško zgodbo ali večjo funkcionalnost, ali omeni spec, plan ali tasks.
---

# Specifikacijski tok

Mapa: `docs/specs/NNN-kratko-ime/` (`NNN` = naslednja številka, `001`, `002` ...; ime slovensko z vezaji).

## 1. spec.md – KAJ in ZAKAJ (brez tehničnih podrobnosti)

Predloga: [templates/spec.md](templates/spec.md). Vsebuje uporabniško zgodbo v obliki projekta (»Kot … želim …, da …«), vlogo, odvisnosti od obstoječih zgodb (US-xx), 4–6 preverljivih sprejemnih kriterijev, izven obsega in odprta vprašanja. Pravila vidnosti (P1) prevzemi iz `docs/05-uporabniske-zgodbe.md`.

**Ustavi se** in prosi uporabnika, da potrdi spec, če ga ni napisal sam.

## 2. plan.md – KAKO

Predloga: [templates/plan.md](templates/plan.md). Pred pisanjem preberi `AGENTS.md`, relevantne ADR, kodo, ki jo boš spreminjal, in obstoječe teste te domene. Načrt navede: spremembe API (metoda, pot, vloge, odgovori), spremembe baze (nova migracija ali »brez«), backend module, frontend module, teste, dokumentacijo, tveganja in alternative. Vsak sprejemni kriterij mora biti pokrit (tabela kriterij -> rešitev -> test). Če funkcionalnost spremeni vedenje obstoječe poti ali metode, z iskanjem po `*.test.ts` (pot in metoda, npr. `'DELETE'`) poišči teste, ki preverjajo staro vedenje, in jih navedi v načrtu.

**Ustavi se** in prosi uporabnika za pregled načrta. Popravke uporabnika vnesi v `plan.md` in jih zabeleži v razdelku »Popravki po pregledu«.

## 3. tasks.md – naloge

Predloga: [templates/tasks.md](templates/tasks.md). Majhne naloge (vsaka 5–30 min), oštevilčene `T1`, `T2` ..., v vrstnem redu izvedbe, z datotekami in kriterijem »končano«. Testi so lastne naloge ali del naloge (ne na koncu kot ena velika naloga). Zadnja naloga: lint, tipi, testi, dokumentacija.

## 4. Implementacija

- Izvajaj naloge po vrsti; po vsaki označi `- [x]` v `tasks.md`.
- Za endpoint uporabi skill `add-api-endpoint`, za teste `write-tests`, za arhitekturno odločitev `write-adr`.
- Po vsaki nalogi, ki spremeni kodo, poženi lint in teste spremenjene mape.
- Če se med delom izkaže, da je načrt napačen, najprej posodobi `plan.md` (in povej uporabniku), nato kodo.

## 5. Pull request

Veja `feature/NNN-kratko-ime`, PR v `main`. Opis PR vsebuje: povzetek, povezavo na `docs/specs/NNN-*/`, kako je bil uporabljen kateri skill, orodje in model agenta, število ročnih posegov/popravkov agenta in kaj je bilo zato dodano v `AGENTS.md` ali skille. CI (`lint`, `build`, `test`) mora biti zelen.
