# 001 – Izvoz poslov testa v CSV

| | |
|---|---|
| **Zgodba** | US-18 (nova) |
| **Vloga** | Trgovec (tudi mentor in bralec deljenega testa) |
| **Odvisnosti** | US-06 Prikaz rezultatov testa (seznam poslov, pravila vidnosti), US-07 Stroški borze, US-10 Deljenje |
| **Stanje** | potrjeno (2026-12-02) |

## Uporabniška zgodba

Kot trgovec želim vse posle izvedenega testa izvoziti v datoteko CSV, da jih lahko podrobneje analiziram v preglednici (Excel, LibreOffice, Google Sheets) ali v lastnih skriptah.

## Sprejemni kriteriji

1. Na strani rezultatov testa (US-06) je pod seznamom poslov gumb »Izvozi CSV«. Klik prenese datoteko z imenom `test-<id>-posli.csv`.
2. Datoteka vsebuje **vse** posle testa (ne samo trenutne strani po 20), razvrščene po času vstopa, z glavo in enim poslom na vrstico. Stolpci: `#`, `sredstvo`, `smer`, `vstop` in `izstop` (UTC, `LLLL-MM-DD UU:MM:SS`), `vstopna_cena`, `izstopna_cena`, `kolicina`, `bruto`, `provizija`, `razpon`, `neto`.
3. Številke so zapisane z decimalno piko in brez ločil tisočic; za vsak posel velja `neto = bruto − provizija − razpon` (kot v US-07). Datoteka je UTF-8 z BOM, da jo Excel pravilno odpre.
4. Izvoz smejo dobiti isti uporabniki, ki smejo videti rezultate testa (US-06, merilo 5): lastnik, mentor aktivnega učenca za oddane teste in drugi trgovci, če je test deljen. Za vse ostale in za neobstoječ test sistem vrne `404` (P1); brez prijave `401`.
5. Test brez poslov vrne datoteko samo z glavo; gumb je viden tudi takrat.
6. Izvoz ne spremeni testa ali njegovih rezultatov (samo branje).

## Izven obsega

- Izvoz krivulje vrednosti računa, metrik ali primerjave več testov.
- Drugi formati (XLSX, PDF; PDF je med kasnejšimi nadgradnjami v `docs/02`).
- Izbira stolpcev, ločila ali časovnega pasu.

## Odločitve ob potrditvi

- Ločilo je vejica (RFC 4180) z decimalno piko, ker je datoteka namenjena tudi skriptam.
