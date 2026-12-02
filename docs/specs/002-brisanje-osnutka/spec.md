# 002 – Brisanje osnutka testa

| | |
|---|---|
| **Zgodba** | US-19 (nova) |
| **Vloga** | Trgovec |
| **Odvisnosti** | US-05 Zagon testa (nastane osnutek), US-06 Rezultati (seznam in stran testa), US-12 Oddaja testa (stroj stanj), US-10 Deljenje |
| **Stanje** | potrjeno (2026-12-03) |

## Uporabniška zgodba

Kot trgovec želim izbrisati svoj test, ki je še v stanju osnutek, da iz seznama odstranim neuspele ali poskusne teste in ostanejo samo tisti, ki jih nameravam primerjati ali oddati mentorju.

## Sprejemni kriteriji

1. Na strani rezultatov lastnega testa v stanju `draft` je gumb »Izbriši test«; izbris zahteva potrditev v dveh korakih (kot drugi nepovratni gumbi v aplikaciji). Po izbrisu je uporabnik preusmerjen na seznam testov s potrdilom »Test je izbrisan«.
2. Izbrisati je mogoče samo **lasten** test v stanju **`draft`**. Za test v katerem koli drugem stanju (`submitted`, `in_review`, `changes_requested`, `approved`, `withdrawn`) sistem izbris zavrne z `409` in sporočilom »Izbrisati je mogoče samo osnutek«; gumb za take teste ni prikazan.
3. Tuj test (tudi deljen ali test učenca pri mentorju) in neobstoječ test vrneta `404` (P1); mentor in administrator testov ne brišeta (`403`); brez prijave `401`.
4. Izbris odstrani test v celoti: test izgine iz seznamov (lastnega in deljenih) in iz primerjave, njegovi posli, sredstva in zgodovina stanj se izbrišejo; stran testa nato vrne `404`.
5. Izbris osnutka, ki je nastal s »Ponovi test« (ima prejšnji test), ne spremeni prejšnjega testa; na prejšnjem testu je spet mogoče izvesti »Ponovi test«.
6. Izbris je dostopen tudi agentu prek MCP strežnika (orodje za izbris osnutka), z enakimi pravili.

## Izven obsega

- Brisanje testov v drugih stanjih ali brisanje več testov hkrati.
- Koš (obnovitev izbrisanega testa) in arhiviranje.
- Brisanje s strani administratorja.

## Odločitve ob potrditvi

- Umaknjenih (`withdrawn`) testov ni mogoče izbrisati, ker imajo zgodovino oddaje mentorju (sledljivost, US-12).
- Kriterij 6 ostane: orodje za izbris je del te funkcionalnosti; PR z MCP strežnikom se združi prej.
