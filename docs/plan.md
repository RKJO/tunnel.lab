# Plan całości projektu

Ustalenia z sesji strategicznej 2026-09-14. To jest źródło prawdy dla
roadmapy — README opisuje stan aplikacji, ten plik opisuje dokąd zmierzamy.

## Cel

Propagowanie indoor skydivingu i skydivingu oraz budowa marki instruktora
i coacha latania w tunelu — więcej coachingu i zapisów na zajęcia.

Trzy części w jednym łańcuchu produkcji, budowane w tej kolejności:

```
TUNNEL.LAB          →    STRONA INTERNETOWA       →    SOCIAL MEDIA
fabryka pozycji          wizytówka + blog              dystrybucja
i wizualizacji           + rezerwacje                  gotowych filmów
```

## Część 1 — Tunnel.lab: fabryka pozycji (rozwijana najpierw)

Główne narzędzie produkcyjne — tu powstają wszystkie pozycje, figury
i wizualizacje.

1. **Cztery działy jako dane** — działy treści to rekordy w bazie,
   nowy dział dodaje się z panelu admina bez zmian w kodzie. Seed:
   Body Flight Positions · Dynamic (solo / 2-way / 4-way) ·
   FS (2-way / 4-way) · VFS.
2. **Wielu flyerów — konfiguracje 1 / 2 / 4** — figury zespołowe.
   Priorytet #1: odblokowuje działy 2-way i 4-way.
3. **Otoczenie i scenerie** — tunel osadzony w przestrzeni (podłoga,
   tło) oraz sceneria nieba: ta sama pozycja pokazana w skoku —
   samolot, freefall, chmury, otwarcie spadochronu i odlot. Fokus
   zostaje na swobodnym spadaniu.
4. **Eksport wideo** — render przebiegu do pliku; surowiec dla social.
5. **Awatary** — research od zaraz (dostępne modele, licencje, pipeline
   Blender→glTF, retarget na obecny silnik), potem biblioteka postaci:
   stylizowane-ale-realistyczne plus wersje fun. Własne projekty —
   bez cudzego IP w materiałach publikowanych publicznie.
6. **Przepływ powietrza** — włączany widok strug omijających ciało
   flyera; edukacyjne i pokazowe zarazem.
7. **Równolegle przez cały etap: treści** — pozycje (komplet belly
   i dalej), figury wg taksonomii IBA i reguł FAI. Źródła: wiedza
   własna instruktora, IBA, zawody indoor skydivingu, Leo Volkov
   (body flight positions), Art of Flying.

## Część 2 — Strona internetowa

Zamienia widzów w klientów. Przed startem: osobna, dłuższa dyskusja
projektowa.

1. **O instruktorze i szkole** — kim jest, oferta coachingu, zajęcia
   (w tym dla dzieci), zapisy.
2. **Rezerwacje i kontakt** — zapisy na zajęcia i coaching; komunikator
   (WhatsApp do uwzględnienia).
3. **Blog/vlog z wizualizacjami** — uproszczony, publiczny odtwarzacz
   przebiegów z Tunnel.lab: bez edycji, tylko odtwarzanie, pauza
   i przewijanie w obie strony, z przełącznikiem widoku
   tunel ↔ skok spadochronowy.

## Część 3 — Social media (Instagram / TikTok / Facebook)

Filmy instruktażowe renderowane wg scenariusza.

1. **Scenariusze wideo** — np. flyer wlatuje do tunelu albo spada
   ze spadochronem w tej samej pozycji.
2. **Montaż** — voiceover instruktora plus muzyka.
3. **Pipeline publikacji** — od przebiegu w Tunnel.lab do gotowego
   posta; opisy formacji, szablony, harmonogram.

## Zasady pracy

- Nowy etap = nowa sesja. Start od **plan mode i 10 pytań** do
  właściciela projektu — dopiero potem implementacja.
- Każdy etap i każda sesja kończy się **pushem** oraz **handoffem** —
  krótkim dokumentem przekazania dla następnej sesji: co zrobione,
  co otwarte, od czego zacząć.
