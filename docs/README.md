# Dokumentacja

Wszystko, co wiemy o lataniu w tunelu, ze źródłami, i opis tego, co potrafi aplikacja. Te same pliki czyta Claude, kiedy pracuje nad
projektem. Najczęściej potrzebne: [Dynamic Speed](indoor-skydiving/dynamic.md), [Lab](aplikacja/lab.md) i
[czego jeszcze nie wiemy](indoor-skydiving/luki.md).

## Indoor skydiving

- [Słownik](indoor-skydiving/slownik.md): pojęcia z tunelu, przepisów i Laba, skróty
- [Pozycja, Tor, Figura, Sekwencja](indoor-skydiving/klasyfikacja.md): co czym jest, z przypadkami granicznymi
- [Spis biblioteki](indoor-skydiving/spis-biblioteki.md): wszystkie Tory, Figury i Sekwencje z numerami K
- [Tunel i komora](indoor-skydiving/tunel.md): obieg powietrza, wymiary, linie sędziowskie i Ring, kamery we FlySpocie
- [Pozycje](indoor-skydiving/pozycje.md): belly, back, head up, head down, najczęstsze błędy, kąty
- [Ruchy](indoor-skydiving/ruchy.md): przód, tył, boki, obroty, góra i dół, carving
- [Tranzycje](indoor-skydiving/tranzycje.md): przejścia między pozycjami, salta, layouty, orbity, breakery
- [Dynamic Speed](indoor-skydiving/dynamic.md): runda, kary i bust, Snake z góry, Vertical, Mixer, przejścia
- [Formation Skydiving](indoor-skydiving/fs.md): zasady i pule 2-way i 4-way
- [Vertical Formation Skydiving](indoor-skydiving/vfs.md): zasady i pule 2-way i 4-way
- [Poziomy IBA](indoor-skydiving/poziomy-iba.md): od Flyer 1 do Dynamic Pro
- [Zawody](indoor-skydiving/zawody.md): przepisy, konkurencje, całe rundy na filmach
- [Tunel przed kursem AFF](indoor-skydiving/aff.md): co ćwiczymy, wymagania szkół i przepisy
- [FlySpot](indoor-skydiving/flyspot.md): kto może latać, przed lotem, rezerwacja, film
- [Źródła](indoor-skydiving/zrodla.md): przepisy, pule, kanały z filmami, nasze pomiary
- [Czego jeszcze nie wiemy](indoor-skydiving/luki.md): pytania do instruktora i do źródeł

## Aplikacja

- [Przegląd](aplikacja/README.md): adresy, role, z czego się składa
- [Lab](aplikacja/lab.md): Pozycja, Tor, Waypoint, Szyk, Sekwencja, generator rund, eksport, skróty
- [Player](aplikacja/player.md): co widzi oglądający, linki do lotów
- [Z filmu do szkicu](aplikacja/film.md): kamery, półka „Szkice z filmu”, wzorcowa linia Snake'a
- [Strona made4.pl](aplikacja/strona.md): podstrony, „Kiedy lecimy?”, biblioteka, artykuły
- [Vouchery, zgłoszenia i wycena](aplikacja/vouchery.md): od zamówienia do lotu i faktury
- [Gdzie co jest zapisane](aplikacja/dane.md): baza, pliki, filmy, wdrożenie, kopie

## Badania i materiały

- [Filmy do nauki i analizy](materialy-wideo-pozycje.md): ponad sto filmów: pozycje, figury, całe rundy z kamery sędziowskiej
- [Katalog figur](katalog-figur.md): każda figura Dynamic rozpisana na Tory, pule i przejścia
- [Pozycje i kąty](biblioteka/generator/pozycje-katy.md): skąd jest każda liczba w tabeli kątów, a co jest szacunkiem
- [Konstrukcja tunelu](research-tunel-konstrukcja.md): wymiary, patenty, producenci
- [Pozycja z filmu](research-pozycje-z-wideo.md): jak odczytać ciało z nagrania i z jaką dokładnością
- [Szkielet i zakresy ruchu](szkielet-i-zakresy.md): stawy awatara i normy anatomiczne
- [Sceneria i awatary](research-sceneria-awatary.md): możliwości, które rozważaliśmy
- [Kurs AFF](artykul-aff-wymagania.md): notatki do artykułu, wymagania szkół
- [Teksty-wzorce](teksty-wzorce.md): jak piszą inne tunele i trenerzy, fakty z regulaminu FlySpotu
- [Społeczność i gra](spolecznosc-i-gra.md): ilu jest latających, pomysł na grę, sponsorzy
- [Konsorcjum badawcze UE](konsorcjum-badawcze-ue.md): czy badania w tunelu mają szansę na finansowanie

## Plany i decyzje

- [Plan całości](plan.md): dokąd zmierza projekt, etap po etapie
- [Biblioteka Laba](biblioteka/README.md): układ, kolejność nagrywania, pytania na wspólną sesję
- [Figury do nagrania](etap-c-lista.md): lista do odhaczania
- [Strona made4.pl](strona-www.md): ustalenia i decyzje
- [Pomysły](pomysly.md): rzeczy bez terminu
- [Funkcje i wartość](funkcje-i-wartosc.md): co aplikacja potrafi, konkurencja, wycena z października 2026
- [Produkt](../PRODUCT.md): dla kogo jest aplikacja i zasady projektowania

## Technika

- [Uruchomienie i budowa](../README.md): jak odpalić projekt, testy, architektura
- [Deploy na MyDevil](deploy-mydevil.md): konfiguracja serwera, zadania w cronie, co robić, gdy wdrożenie padnie
- [Klucz SSH](klucz-ssh.md): jak GitHub wchodzi na serwer
- [Narzędzie „Pozycja z filmu”](../tools/pose-from-video/README.md): polecenia, kalibracja kamer, dokładność
- [Awatary](awatary.md): sześć postaci, decyzje i referencje
- [Awatary, narzędzie](../tools/avatars/README.md): jak powstaje nowa postać
- [Tunel i Zawody, narzędzie](../tools/blender-hala/README.md): model sali, widzowie i wypał światła
- [Samolot w Niebie, narzędzie](../tools/blender-samolot/README.md): model Skyvana, malowanie i wypał światła
- [Skill „realistyczne-scenerie”](../.claude/skills/realistyczne-scenerie/SKILL.md): jak robimy realistyczne sceny 3D
- [Kiedy lecimy, API FlySpotu](kiedy-lecimy-flyspot.md): skąd są wolne terminy

## Archiwum

- [Handoff](handoff.md): dziennik sesji, od najnowszych decyzji do początku projektu
- [Specyfikacje](superpowers/specs): projekty funkcji sprzed budowy
- [Plany wdrożeń](superpowers/plans): plany budowy krok po kroku
- [Film na wejściu, Higgsfield](hero-higgsfield.md): brief filmu na stronę główną
- [Film na wejściu, Motion](hero-framer-motion.md): druga propozycja
- [Baza wiedzy, PDF](indoor-skydiving/indoor-skydiving-baza-wiedzy.pdf): stan z 24 grudnia 2026, starsza wersja rozdziałów o lataniu
