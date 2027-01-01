# Podstawy: pozycje, tory i tranzycje

Kopia paczek z rysowania podstaw (od 1.01.2027). Do bazy wchodzą przez „Szkice i uwagi” na telefonie, nieopublikowane.

- `podstawy-1-belly.json`: Pozycja „Belly mantis” i 7 Torów belly (K2–K8). Podmienia pięć starych szkiców z katalogu, bez nowych numerów.
- Dalej: back, tranzycje belly ↔ back, seat.

Tory są liczone z Pozycji, która jest w bazie (1.01.2027: belly z przechyłem −97°), a nie z `src/poses/`. Stare szkice z `scripts/szkice-katalogu.mjs` brały ją z kodu, więc kierunek lotu nie zgadzał się z ciałem.

`skrypt/` to generator: `npm ci`, potem `node belly.mjs` w tym katalogu. Rysuje też arkusze podglądu (lewa strona ciała czerwona, prawa niebieska).
