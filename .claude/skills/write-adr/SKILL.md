---
name: write-adr
description: Zapis arhitekturne odločitve (ADR) v docs/adr/ po predlogi projekta. Uporabi, ko sprememba uvede novo storitev, knjižnico, način shranjevanja, avtentikacije ali namestitve, ali ko uporabnik prosi za ADR.
---

# Nov ADR

1. Preberi obstoječe ADR v `docs/adr/` in preveri, ali odločitev že obstaja ali jo nova nadomesti.
2. Določi naslednjo številko: največja `NNNN` v `docs/adr/` + 1 (štirimestno, npr. `0009`).
3. Ime datoteke: `docs/adr/NNNN_Kratek-opis-z-vezaji.md` (slovensko, velika začetnica, besede z `-`), npr. `0009_Lint-z-oxlint.md`.
4. Kopiraj strukturo iz `docs/adr/adr-template.md` (MADR). Obvezni razdelki:
   - frontmatter `status` (`proposed` ali `accepted`), `date` (danes, `YYYY-MM-DD`), `decision-makers`,
   - `# Naslov` – problem in rešitev v enem stavku,
   - `## Kontekst in opis problema` – 2–4 stavki, zakaj je odločitev potrebna,
   - `## Dejavniki odločitve`,
   - `## Obravnavane možnosti` – vsaj dve,
   - `## Rezultat odločitve` – »Izbrana možnost: »…«, ker …« ter `### Posledice` (dobro/slabo),
   - `### Potrditev` – kako se skladnost preveri (test, lint, CI, pregled).
   Neobvezne razdelke, ki niso relevantni, odstrani.
5. Če nova odločitev nadomesti staro: staremu ADR nastavi `status: superseded by ADR-NNNN`.
6. Če ADR vpliva na skladnost, dopolni tabelo »ADR« v `README.md` (poglavje 13).
7. Piši v slovenščini, jedrnato (ADR v projektu imajo 30–80 vrstic).
