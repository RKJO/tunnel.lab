---
name: realistyczne-scenerie
description: Buduje realistyczne scenerie i obiekty 3D do three.js / react-three-fiber (sala, tunel, samolot, teren): od zdjęć wzorcowych, przez model w Blenderze z Pythona i wypał światła, po specjalistów i dwie tury krytyki. Użyj, gdy ktoś chce nową scenerię, tło, pojazd albo budynek w aplikacji 3D, albo gdy scena „wygląda jak grafika komputerowa”.
---

# Realistyczne scenerie 3D

Sprawdzone na czterech sceneriach Made4: Studio, Tunel, Zawody i samolot w Niebie. Realizm brał się z czterech rzeczy, w tej kolejności:
**prawdziwe wymiary → światło wypalone z odbiciami → niedoskonałości → krytyka obok zdjęcia.** Same tekstury nie pomagały.

## Kolejność pracy

1. **Układ funkcjonalny, zanim powstanie jakikolwiek model.** Na jednej stronie: po co jest sceneria, co widać z każdej istniejącej kamery
   (współrzędne, pole widzenia), co nigdy nie może zasłonić bohatera, skąd idzie światło, budżet (MB, trójkąty, wywołania rysowania, telefon).
   Wspólny układ współrzędnych i jednostki zapisz tu raz.
2. **Zdjęcia wzorcowe.** 5–8 kadrów: ogólny, z boku, od spodu, wnętrze, detal materiału. Wymiary bierz z danych, resztę mierz ze zdjęć.
   Zdjęcia służą do porównań: nie wchodzą do plików, a cudze znaki, barwy i twarze zostają na nich.
3. **Bryła z liczb** (`references/blender.md`). Skrypt w Pythonie, nie klikanie: każda poprawka krytyka to zmiana jednej liczby.
   Od razu render z zaznaczonymi na czerwono ściankami odwróconymi tyłem.
4. **Specjaliści, równolegle, na pierwszych renderach.** Każdy dostaje to samo krótkie zadanie (cel, układ, budżet, ścieżki) i oddaje plan
   z liczbami, nie kod: bryła, tekstury, światło i materiał, a przy animacji ruch i kamera. Gotowe zlecenia: `references/krytyka.md`.
5. **Wdrożenie planów**, potem wypał (`references/swiatlo.md`). Bryła i UV przed wypałem: każda zmiana siatki unieważnia mapę światła.
6. **Obraz w aplikacji, nie w Blenderze.** Tone mapping jest inny: cień poprawny w podglądzie AgX bywa czarny w ACES.
7. **Dwie tury krytyki** na zrzutach z aplikacji obok zdjęć. Krytycy nie widzieli budowy. Każda uwaga musi mieć zrzut, przyczynę i liczbę.
8. **Telefon, wydajność, testy.** Pion i poziom, czas klatki, pliki doczytywane dopiero po wyborze, ścieżka awaryjna, gdy się nie wczytają.

Stan zapisuj po każdym etapie (plany i zrzuty w plikach, commit), a długie wypały dziel na części z innym ziarnem i uśredniaj.

## Co daje realizm (od największego zysku)

- **Światło rozproszone wypalone w Cycles**, a na żywo tylko odbicia. Prawdziwe cienie kontaktowe i odbicia kolorów za darmo na telefonie.
- **Odbicie tego samego otoczenia**, które widać w tle, rozmyte szorstkością. Połysk musi się zmieniać na powierzchni, inaczej jest plastik.
- **Światło odbite od ziemi.** Bez niego spody i wnęki są czarne. To najczęstszy brak.
- **Skala z drobiazgów:** klamki, nity, wycieraczki, śruby, szczeliny 3 mm. Oko mierzy nimi resztę.
- **Zużycie z przyczyną:** sadza za wydechem, starta krawędź natarcia, brud przy progu, smugi zgodnie z wiatrem i grawitacją. Równy szum wygląda sztucznie.
- **Styki prawie niewidoczne.** Każda linia blachy narysowana na ciemno robi z obiektu zabawkę w kratkę; mocne są tylko prawdziwe szczeliny.
- **Kolory z rzeczywistości:** biel ok. 228, nie 255; czerń ok. 25, nie 0. Większość kadru stonowana, jeden mocny kolor.
- **Mgła i kolor nieba za obiektem** w oddali, a przy animacji jednostajny ruch i drobne drgania.

## Pułapki, które już kosztowały czas

| Objaw | Przyczyna | Rada |
| --- | --- | --- |
| Znikające siatki, dziury | ścianki odwrócone | render kontrolny z `Backfacing` na czerwono; orientuj ścianki funkcją kierunku |
| Światło dwa razy | lampy na żywo na wypalonej powierzchni | materiał, który pomija światła, albo podmiana `lights_fragment_*` |
| Migotanie siatek i drutów | element cieńszy niż piksel | schowaj go z daleka albo zastąp średnim kolorem |
| Kreski na szwach | puste tło mapy światła w mipmapach | wypełnij tło kolorem najbliższej wyspy |
| Zepsute normalne | WebP zapisuje kolor w połowie rozdzielczości | AVIF 4:4:4 |
| Wszystkie części w złej teksturze | eksport bez materiałów gubi nazwy | nazwa materiału w nazwie obiektu |
| Obcięty obiekt w oddali | `camera.far` | podnieś na czas ujęcia, `near` też, żeby starczyło głębi |
| Powtarzający się ludzie | klony | wybieraj najrzadszy wariant, lustro, inny kolor ubrania |
| Błysk w cieniu | słońce na żywo nie zna wypalonego cienia | maskuj odbicie słońca jasnością mapy światła |
| Scena czarna po przełączeniu | poprzednia sceneria sprząta tło po następnej | każda czyści tylko to, co sama ustawiła |
| Meble i ludzie zasłaniają bohatera | kamera stoi za nimi | oznacz każdy przedmiot w siatce (środek, promień, wysokość) i chowaj w shaderze cały, gdy leży między okiem a bohaterem |
| Cień po schowanym meblu | światło podłogi jest wypalone | druga mapa podłogi bez przedmiotów, mieszana w tym samym miejscu |
| Z góry widać czarny dach | sala jest zamknięta | nad sufitem ukryj dach i to, co na nim wisi, a widok za oknem rysuj tylko przez szyby |
| Zrzut inny niż na telefonie | programowy WebGL ma niższy poziom jakości | wymuś poziom `full` do zrzutów, płynność mierz na telefonie |

## Animacje i przejścia

Czytaj `references/ruch.md`: jedno ujęcie jako czysta funkcja czasu, koniec dokładnie w kadrze, który przejmuje użytkownik, „Pomiń”
i `prefers-reduced-motion`.

## Granice

Bez logotypów i malowań prawdziwych firm, bez twarzy prawdziwych ludzi, zasoby tylko z licencją, którą da się podać (CC0 najprościej).
Przy każdym zrzucie z sieci zapisz źródło.

## Narzędzia

- `scripts/zrzuty.mjs`: zrzuty aplikacji z podanych kamer albo sekund ujęcia (Playwright).
- `scripts/arkusz.py`: kilka obrazów na jednym arkuszu, do oglądania i dla krytyków.
- W repo `tunnel.lab` gotowe wzory: `tools/blender-hala/` (wnętrze) i `tools/blender-samolot/` (pojazd).
