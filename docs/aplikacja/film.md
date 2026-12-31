# Z filmu do szkicu

Z nagrania lotu powstaje szkic: Tor z ułożeniem ciała, który poprawiasz w Labie. Zasady są dwie: **film nie trafia na serwer**, a **wynik jest
nieopublikowany**.

## Trzy drogi

| Droga | Kiedy | Co robi |
| --- | --- | --- |
| **Kamery stojące**, 1–3 naraz (`npm run wideo:stala`) | nagrania z kamer FlySpotu albo telefonu na statywie | tnie film na loty, liczy położenie i ciało z kilku kamer, sprawdza figurę z przepisami |
| **Aplikacja „Wideo”** (`npm run wideo`) | jeden film z ręki, rolka z Instagrama, film z YouTube | kolejka filmów, szkic szybki i dokładny, porównanie z filmem, rolka 9:16 |
| **Zakładka „Wideo” w Labie** | szkic już jest, chcesz go obejrzeć przy filmie | wczytuje szkic (JSON), pokazuje film obok awatara i zapisuje szkic na półkę |

Dwie pierwsze liczą na komputerze albo w sesji z Claude, nie na serwerze. Instrukcja krok po kroku, z poleceniami:
[Pozycja z filmu](../../tools/pose-from-video/README.md).

## Jak nagrywać

- **Najlepiej kilka kamer naraz.** Z FlySpotu przydają się Centreline i Sideline, przy Snake'ach też Ring. Do Verticali Ring nie wystarczy,
  bo widzi flyera tylko do ok. 2,3 m: [kamery](../indoor-skydiving/tunel.md#kamery-we-flyspocie-warszawa).
- **Telefon** musi stać. Kamerę, która się nie ruszyła, mierzy się raz.
- **Jedna osoba w kadrze.** Przy widzach w tle wskazujesz flyera w aplikacji „Wideo”.
- **Podaj figury w kolejności lotu** (np. S-1, S-3, V-2). Program porówna każdy szkic z przepisami i nazwie go po figurze.

## Co sprawdzić najpierw

1. **Inface czy outface.** Ciało odczytane tyłem do przodu leży na filmie prawie tak samo dobrze, a jest to inna figura. Program mówi, w których
   sekundach szkic leci inaczej niż przepisy. W Labie widać to na planie „Kierunek”.
2. **Kiedy flyer przechodzi linie.** Miejsce jest dokładne do ok. 10–15 cm.
3. **Ręce i nogi** przy szybkich obrotach: tu odczyt myli się najczęściej. Zaznacz odcinek i wygładź albo popraw Waypoint.

## Półka „Szkice z filmu”

Szkice zapisują się w bazie same i stoją na górze zakładki Tory, na półce „Szkice z filmu”.

- Trafiają tam z telefonu przez [„Wgraj szkice”](#wgraj-szkice-z-telefonu) albo z komputera po „Wczytaj analizę (JSON)” w zakładce „Wideo”.
- Należą do osobnego konta „szkice-z-filmu”. Poprawiony szkic zapisujesz jako własny Tor, więc oryginał zostaje.
- Ten sam lot wczytany drugi raz nie robi kopii. Skasowany szkic nie wraca przy następnym wdrożeniu.
- **ID:** każdy rekord ma krótki numer z literą: P Pozycja, T Tor, F Figura, SQ Sekwencja, np. T12. Znajdzie go też szukajka. Na telefonie
  dotknięcie ID u góry kopiuje je z nazwą i szerokością linii, do wklejenia w rozmowie z Claude.
- **„Zatwierdź”** robi ze szkicu Twój własny Tor, a szkic zostaje na półce ze znakiem ✓. Drugie zatwierdzenie nie robi drugiej kopii.
  To nie publikacja: gość dalej go nie widzi. Zatwierdza admin, a zmiana lotu zdejmuje zatwierdzenie. Zatwierdzasz zapisany lot, nie
  szerokość linii ustawioną suwakiem.
- **„Do poprawy”** zostaje na samym szkicu. Oba są w [przeglądzie na telefonie](lab.md#na-telefonie).
- Pierwsze osiem to Snake'i S-1 do S-8 z 23 grudnia 2026.

## Wgraj szkice z telefonu

Analiza filmu wraca od Claude jako jeden plik, **paczka**. Mogą w niej być Pozycje, Tory, Figury i Sekwencje naraz.

1. W rozmowie z Claude zapisz plik w telefonie (Pliki).
2. app.made4.pl, ekran po zalogowaniu, **„Szkice i uwagi”**, „Wybierz plik”. Można wybrać kilka naraz.
3. Zobaczysz, co dojdzie, co dostanie nową wersję i co nie wejdzie (z powodem). Dopiero „Wgraj” zapisuje.
4. Przy każdym rekordzie jest numer (np. T44) i „otwórz”.

- **Wszystko wchodzi nieopublikowane.** Publikujesz w bibliotece, jak dotąd.
- **Poprawiona wersja nie robi kopii.** Trafia do tego samego rekordu: numer, nazwa i Figury, które go używają, zostają. Zatwierdzenie
  spada, bo dotyczyło poprzedniej wersji.
- **Twoje rekordy są bezpieczne:** paczka zmienia tylko szkice konta „szkice-z-filmu”, nigdy Twój Tor ani Figurę.
- Paczka może wskazywać to, co już jest w bibliotece, po numerze. „Złóż rundę z F12 i F30” to dla Claude pełna instrukcja.
- Z ustawionym kluczem Claude wgrywa paczkę sam, bez pliku: `npm run wgraj`. Jak to włączyć: [dane](dane.md#wgrywanie-szkiców-bez-pliku).

## Wzorcowa linia Snake'a

Przy Torze, który leci Snake'a z przepisów, zakładka „Tor” ma przycisk „Wzorcowa linia Snake'a”, a na telefonie „Linia” stoi obok osi czasu. Ten sam lot, z tym samym ułożeniem ciała,
idzie po drodze z rysunku w przepisach.

- **Wzorzec jest jeden** dla S-1 do S-8: ta sama droga, wysokość i czas (5 s). Figury różni tylko ciało, więc dwa Snake'i da się porównać
  miejsce po miejscu.
- **Szkic z filmu zostaje lotem z filmu.** Wzorzec stoi obok: przerywana linia na planie „Kierunek” i cienka linia
  w scenie (warstwa „Tor”). Widać, gdzie lot od niego odchodzi.
- **Szerokość linii 100%:** najszerzej, jak mieści się każdy z ośmiu Snake'ów, z rękami przy szybie. Tak figura ma wyglądać.
- **Suwak w lewo:** linia się zwęża, a pod nim widać metry i sekundy przy średniej prędkości z lotu.
- **Bust:** panel mówi, w którym rogu ciało pierwsze nie przechodzi całe za linię. „Na styk” to mniej niż 10 cm.
- **„Najciaśniej bez busta”** (na telefonie „Ciasno, bez busta”) sam znajduje najwęższą linię, na której całe ciało jest co najmniej 10 cm
  za każdą linią.
- **Numery 1–4** i grubsze odcinki to rogi: gdzie zaczyna się skręt i gdzie się kończy.
- **Cienka linia** to lot z filmu, „Wróć do lotu” go przywraca.

Dlaczego bust robi się w rogach i ile daje zwężenie: [Dynamic, linia z góry](../indoor-skydiving/dynamic.md#linia-z-góry).

## Wejścia do tunelu

Wejście jest osobnym Torem, od drzwi do pierwszego rogu Snake'a. Są dwa: „Wejście do head down” i „Wejście do head up”.

- **Z czego są:** każde z czterech wejść nagranych 23 grudnia 2026. Program zgrywa je w czasie i bierze środek, więc ręka źle odczytana
  w jednym locie nie psuje całości. Polecenie: `npm run wideo:wejscia`.
- **Gdzie stoją:** Tory na półce „Szkice z filmu”, a dwie Pozycje „W drzwiach, wejście do…” w kategorii Door. Kopia zapisana jako własny
  Tor staje w kategorii Door. Nic nie jest opublikowane.
- **Do Snake'a:** Tor kończy się w miejscu, w którym zaczynają się wzorce Snake'ów. Wzorzec zaczyna się 30–40 cm obok
  i ok. 45 cm wyżej, bo leci cały czas na jednej wysokości, a prawdziwy Snake zaczyna się nisko.

## Czego jeszcze nie ma

- Verticali i Mixerów z filmu i ich wzorców. Program zna ich zasady, brakuje nagrań.
- Pokazania busta w scenie, pozostałych konektorów i porównania lotu ze wzorcem punkt po punkcie.
- Filmu z telefonu w ręce przy lotach po całej komorze: do tego kamera musi stać.

## Uwagi dla Claude

1. W Bibliotece na telefonie: „Oceń”, „Do poprawy”, uwaga przy momencie lotu ([jak to działa](lab.md#na-telefonie)).
2. Ekran po zalogowaniu, „Szkice i uwagi”, **„Pobierz uwagi”**. Plik `uwagi.json` wysyłasz w rozmowie z Claude. Z kluczem konta szkiców
   Claude bierze je sam: `npm run uwagi -- --plik uwagi.json`.
3. Poprawiony szkic wraca paczką jako nowa wersja tego samego rekordu, a przy uwadze widać odpowiedź. Własnego Toru paczka nie zmienia:
   poprawka staje wtedy obok, jako szkic do zatwierdzenia.
