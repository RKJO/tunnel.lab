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
- Interfejs i dokumentacja po polsku, językiem instruktora: Pozycja, Tor, Figura, Sekwencja, a nie `clip` i `formation`.

## Przed PR-em

`npm run lint`, `npm run test:front`, `npm run build`, w `server/`: `ruff check .` i `manage.py test`. Scenariusze w przeglądarce:
`npm run test:e2e` (CI ich na PR nie puszcza).
