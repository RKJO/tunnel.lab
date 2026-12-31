# Made4 / tunnel.lab

Strona made4.pl i studio 3D app.made4.pl (Lab) instruktora indoor skydivingu. Front: React i three.js (`src/`), backend: Django (`server/`).

## Gdzie co jest

- **Spis dokumentacji:** `docs/README.md`. Admin czyta te same pliki w aplikacji, pod `/dokumentacja/`.
- **Wiedza o lataniu ze źródłami:** `docs/indoor-skydiving/`, czego nie wiemy: `luki.md`. Zajrzyj tam, zanim zaczniesz szukać w sieci.
- **Co potrafi aplikacja:** `docs/aplikacja/`. Gdzie co jest zapisane i jak idzie wdrożenie: `dane.md`.
- **Stan prac i plan:** `docs/handoff.md`, `docs/plan.md`. Uruchomienie i testy: `README.md`.

## Zasady

- Zmiany na osobnej gałęzi i pull request do przejrzenia. Scala właściciel albo Claude po jego zgodzie na ten konkretny PR: `main` od razu
  wdraża się na produkcję.
- Zmieniasz działanie aplikacji? Popraw w tym samym PR rozdział w `docs/aplikacja/`. Nowy dokument dopisz do `docs/README.md`.
- Fakty o lataniu podawaj ze źródłem. Czego nie sprawdziłeś, wpisz do `docs/indoor-skydiving/luki.md`.
- Filmy z lotów nie trafiają na serwer ani do repo. Szkice z filmu są nieopublikowane.
- **Szkice nie idą PR-em.** Nowe Pozycje, Tory, Figury i Sekwencje to paczka: `npm run wgraj` (z kluczem) albo `--plik`, który właściciel
  wgrywa z telefonu. Kształt paczki: `server/library/packs.py`. `film-drafts/` w repo to tylko to, co weszło przed 30.12.2026.
- **Uwagi właściciela do lotów:** `npm run uwagi` (z kluczem) albo `uwagi.json`, który pobiera na telefonie. Poprawiony rekord odsyłasz paczką
  z `answers`: numer uwagi i co zmieniłeś.
- Interfejs i dokumentacja po polsku, językiem instruktora: Pozycja, Tor, Figura, Sekwencja, a nie `clip` i `formation`.

## Przed PR-em

`npm run check` (robi to też hook przed `git push`, włącza go `npm install`). Zmiana widoczna w przeglądarce:
`npm run test:e2e` lokalnie (CI puszcza je tylko na żądanie).
