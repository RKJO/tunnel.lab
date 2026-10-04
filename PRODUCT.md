# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Właściciel — instruktor i coach indoor skydivingu (Rafał).** Buduje bibliotekę Pozycji, Torów,
  Figur i Sekwencji na desktopie, używa jej na briefingu i do materiałów na social. Superuser
  panelu admina.
- **Zaufani instruktorzy.** Konta zakłada właściciel (logowanie hasłem albo Google, bez
  samodzielnej rejestracji). Część z nich dostaje dostęp do panelu admina z ograniczonymi prawami
  (np. tylko biblioteka) — role i grupy muszą być czytelne.
- **Odbiorcy spoza Polski** — docelowo instruktorzy i widzowie anglojęzyczni (potwierdzone
  2026-09-28): angielski będzie potrzebny w adminie i w aplikacji.

## Product Purpose

tunnel.lab to „fabryka pozycji i wizualizacji”: komora tunelu aerodynamicznego w 3D, w której
instruktor układa ciało (Pozycja), prowadzi je po przestrzeni (Tor z waypointami), łączy flyerów
(Figura, 1–n-way) i składa rundy (Sekwencja). Służy do briefingu, publicznego podglądu kombinacji
i jako materiał pod voiceover na social. Cel nadrzędny (docs/plan.md): propagowanie indoor
skydivingu i budowa marki instruktora — więcej coachingu i zapisów.

## Positioning

Narzędzie zrobione przez instruktora dla instruktorów: model danych idzie za tym, jak się naprawdę
uczy i lata w tunelu (orientacje Belly/Back/Head up/Head down/Door, taksonomia IBA, dyscypliny),
a nie za ogólnym edytorem animacji 3D.

## Operating Context

- Edycja wyłącznie na desktopie; telefon służy do oglądania i odtwarzania.
- Biblioteka wspólna: instruktorzy widzą nawzajem swoje rekordy, edytują przez „Kopiuj do siebie”.
- Panel admina Django (`/admin`) to jedyna droga zakładania kont, blokowania Pozycji przed
  usunięciem i porządkowania katalogu.
- Produkcja: made4.pl (MyDevil, Passenger), wdrożenie z CI przy pushu na `main`.

## Capabilities and Constraints

- Terminologia (PL / EN): Pozycja / Pose, Tor / Track (w kodzie `clip`), Waypoint, Figura /
  Figure (w kodzie `formation`), Sekwencja / Sequence, Dyscyplina / Discipline, Kategoria Pozycji /
  Pose kind. Nazwy pozycji tunelowych zostają angielskie w obu językach (Belly, Back fly, Sit fly).
- Interfejs aplikacji dziś tylko po polsku; wersja angielska to potwierdzony kierunek — spec i plan:
  `docs/superpowers/specs/2026-10-04-wersja-en-design.md` (do potwierdzenia).
- Backend: Django + DRF + allauth (Google); front: React + Three.js (Vite). Bez nowych zależności
  bez potrzeby.
- Baza jest źródłem prawdy katalogu; Pozycje bazowe mogą być zablokowane przed usunięciem.

## Brand Commitments

Nazwa tunnel.lab / Chamber. Paleta z vaultu (05-Brand/visual_system.md), zaszyta w
`src/styles/tokens.css`: ciemne tło, czerwony „air”, złamana biel „suit”, żółte ostrzeżenia.

## Evidence on Hand

Katalog 25 Pozycji bazowych (`poses-dump.json`, `src/poses/`), katalog figur
(`docs/katalog-figur.md`). Brak klientów, opinii i liczb do pokazania — nie wymyślać.

## Product Principles

1. Język instruktora przed językiem programisty — Pozycja, Tor, Figura, nie „clip” i „formation”.
2. Nic nie ginie po cichu — usuwanie potwierdzane, blokowalne, odwracalne tam, gdzie się da.
3. Desktop do pracy, telefon do pokazu.
4. Jedna biblioteka dla wszystkich instruktorów, własność rekordów widoczna.
