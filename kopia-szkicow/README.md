# Porządki: szkice z JSON-ów do bazy

Zadanie na sesję przy komputerze. Zlecił Rafał 31.12.2026. Cel: szkice żyją w bazie, JSON-y są tylko kopią, a w kodzie nie ma już drugiej drogi ich wgrywania.

## Stan na 31.12.2026

- Szkice wchodzą do bazy dwiema drogami:
  1. **Paczka** (działa): „Szkice i uwagi” na telefonie albo `npm run wgraj`, `POST /api/drafts/`.
  2. **Stara**: 24 pliki w `server/library/film-drafts/`, wgrywane przy każdym wdrożeniu przez `manage.py add_drafts`, każdy raz.
- Na lokalnej kopii bazy sprawdzone: `add_drafts` po paczce niczego nie cofa.
- Paczki do wgrania leżą na gałęzi `kopia/szkice-json`, w katalogu `kopia-szkicow/`:
  - `snake-nogi.json`: wyprostowane nogi we wzorcach S-1 i S-2 oraz w „Próba S-2: carve 1, inface”. Rafał wgrywa ją sam z telefonu. **Zapytaj, czy weszła.**
  - `exit-do-tunelu.json` (1.01.2027): Pozycje „Exit do head down” i „Exit do head up”, dłuższe Tory obu wejść oraz Figury i Sekwencje z dawnej paczki `wejscia-i-snake.json`, którą zastępuje. **Zapytaj, czy weszła.** Po niej Pozycje „W drzwiach, wejście do head down / head up” nie są już używane.

## Kroki

1. **Dostęp (Rafał).** Trzy kroki z `docs/aplikacja/dane.md`, „Wgrywanie szkiców bez pliku”: klucz dla konta „szkice-z-filmu”, zmienna `WIDEO_API_TOKEN`, dozwolony adres `app.made4.pl`. Klucza nie wklejać na czacie.
2. **Kopia bazy.** `pg_dump` i katalog `media`, według `docs/biblioteka/README.md`, „Czyszczenie bazy: procedura”. Bez niej nie iść dalej.
3. **Paczki.** `npm run wgraj -- <plik> --sprawdz` dla obu, potem bez `--sprawdz` to, czego w bazie nie ma. Ponowne wgranie tej samej paczki nie robi kopii.
4. **Porównanie.** Każdy rekord z 24 plików ma być w bazie albo być świadomie skasowany czy zmieniony przez Rafała. Listę różnic pokazać mu przed krokiem 5.
5. **JSON-y do kopii.** Spakować `server/library/film-drafts/` i obie paczki do jednego zipa na komputerze Rafała, obok kopii bazy. W gicie zostają w historii; oznaczyć tagiem ostatni commit z plikami.
6. **Kod, osobna gałąź i PR:**
   - pliki potrzebne testom i skryptom przenieść do narzędzi, np. `tools/pose-from-video/wzorce/`: 8 Snake'ów z `2026-12-23-snake/` i 8 wzorców z `2026-12-26-wzorce-snake/`. Czytają je `src/anim/sequence.test.mjs`, `tools/pose-from-video/reference.test.mjs`, `scripts/szkice-katalogu.mjs` i `scripts/wzorzec.mjs`;
   - usunąć resztę `film-drafts/`, `manage.py add_drafts` i jego wywołanie w `server/deploy/remote-deploy.sh`;
   - z `server/library/tests/test_drafts.py` zostawić to, co sprawdza paczki;
   - modelu `AddedDraft` **nie usuwać**: paczki rozpoznają po nim szkice, które weszły starą drogą;
   - poprawić `CLAUDE.md`, `docs/aplikacja/dane.md`, `docs/biblioteka/README.md`, `tools/pose-from-video/README.md`;
   - opisać, że pusta baza po tej zmianie nie dostanie szkiców sama: trzeba wgrać paczki z kopii.
7. **Na koniec** skasować gałąź `kopia/szkice-json`, gdy jej pliki są w zipie i w bazie.

## Zasady

- Film nie trafia na serwer, szkice zostają nieopublikowane.
- Rekordów Rafała i jego zatwierdzonych kopii nie ruszać.
- PR czeka na jego przejrzenie, bez scalania. Przed skasowaniem czegokolwiek z bazy albo gałęzi zapytać.
