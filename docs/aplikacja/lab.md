# Lab: studio

Komora tunelu w 3D, w której układasz ciało, prowadzisz je po komorze i składasz z tego figury i rundy. Edycja działa na komputerze.
Na telefonie Lab pokazuje bibliotekę i odtwarza loty: [„Na telefonie”](#na-telefonie).

## Cztery poziomy

Każdy poziom buduje się z poprzedniego. Biblioteka po lewej ma trzy zakładki: Pozycje i Tory, Figury, Sekwencje.

| Poziom | Co to jest | Z czego |
| --- | --- | --- |
| Pozycja | ułożenie ciała w miejscu | kąty stawów |
| Tor | lot jednej osoby | Waypointy: kiedy, gdzie i w jakiej Pozycji |
| Figura | jeden albo kilka Torów naraz (1, 2 albo 4 flyerów) | Tory z przesunięciem i opóźnieniem |
| Sekwencja | Figury jedna po drugiej, np. cała runda | Figury i przejścia między nimi |

**Biblioteka** to rozwijane drzewo. Otwarta jest gałąź z tym, co edytujesz; szukanie i filtry rozwijają trafienia same.

- **Pozycje i Tory:** gałąź na kategorię z sylwetką, w niej Tory i Pozycje. Na górze gałąź [„Szkice z filmu”](film.md#półka-szkice-z-filmu).
- **Figury i Sekwencje:** działy, a w Dynamic, FS i VFS dalej liczba osób: Solo, 2-way, 4-way.

**Dział** nad listą (Podstawy albo jeden z kierunków: Freefly, Dynamic, FS, VFS) zostawia jedną część biblioteki, tę samą we wszystkich trzech zakładkach. Przeglądarka pamięta wybór.

| Dział | Co w nim jest |
| --- | --- |
| Podstawy | belly, back, tranzycje między nimi, head up |
| Freefly | head down, carving w head up i head down, switching, layouty, orbity, stall, flare, breaker |
| Dynamic, FS, VFS | Figury i rundy z zawodów, w Dynamic także Snake'i z filmu i wejścia |

Dział liczy się sam: z dyscypliny i grupy Figury, z planu biblioteki, z nazwy, a na końcu z tego, co jest w środku. Figurę i Sekwencję
przeniesiesz do dyscypliny, zaznaczając ją przy zapisie.

**Do zrobienia:** czego jeszcze nie ma, stoi w drzewie na swoim miejscu, przygaszone i z numerem K. Po rozwinięciu ma opis i film.
Liczba przy gałęzi mówi „zrobione / wszystkie”. Wiersz znika, gdy zapiszesz rekord z tym kodem albo nazwą. Przycisk „Do zrobienia” nad listą
chowa cały plan. Gość go nie widzi.

Do tego „Nowy” (cztery wybory) i kropki przy zakładkach z niezapisanymi zmianami.

## Edycja pod sceną

| Zakładka | Co robisz |
| --- | --- |
| Pozycja ciała | suwaki stawów w partiach (ciało, tors i głowa, ramiona, miednica i nogi) z zakresem normy, blokada symetrii; kończynę możesz też złapać w scenie |
| Tor | wzorce ruchu: Carving, Eagle, Reverse Eagle, Przód / tył, Side slide, Góra / dół, Turn w miejscu, Pętla; wielkość i czas; przy Snake'u [wzorcowa linia](film.md#wzorcowa-linia-snakea) |
| Waypoint | miejsce, wysokość, kurs i Pozycja punktu; kilka punktów naraz: przesuwanie, obrót, wygładzanie odcinka, usuwanie |
| Szyk | liczba flyerów, miejsce i opóźnienie każdego, „Za liderem”, awatar i kask Czarnego i Czerwonego (Sky albo Cookie, jeden wybór dla wszystkich) |
| Wideo | film z dysku obok awatara i szkic z filmu (JSON); film nie wychodzi z przeglądarki |

- **Kilka Waypointów naraz:** Shift+klik na osi zaznacza odcinek, Ctrl+klik pojedyncze punkty. Suwaki ruszają wszystkie o tyle samo.
- **Wygładzanie** podaje czas: znika to, co trwa krócej. Osobno wygładza się miejsce i tempo, obrót ciała, ręce i nogi. Cienka linia
  w scenie to lot sprzed zmiany.
- **Wiatr** w nagłówku paska: nawiew porusza ciałem, bezwładność działa przy odtwarzaniu. Jest jeden na całą komorę i nie zmienia
  zapisanego lotu.
- **Cofnij i Ponów** działają na wszystko.

## Scena i player

- **Widok, ujęcia:** Swobodna, Przód, Bok, Góra, Cała komora i dwie kamery sędziowskie: Sideline i Centreline, z wyciągiem z przepisów.
- **Kamera a sceneria:** zmiana scenerii nie rusza kamery. Wyjątek to Przekrój: pokazuje cały obieg, a po wyjściu wraca Twój kadr.
  Drugie kliknięcie w wybrane ujęcie ustawia je od nowa.
- **Widok, sceneria:** Tunel, Studio, Zawody, Przekrój (jak działa obieg powietrza) i Niebo, do tego moc światła i chmury. W Niebie przycisk Samolot włącza skok ze Skyvana ([opis w playerze](player.md)).
  - **Studio:** sama komora na postumencie w ciemnej pustce. Sześć suwaków (Przód, Prawo, Tył, Lewo, Góra, Dół) doświetla flyera
    z każdej strony, a lamp nie widać. Kierunki są takie jak w ujęciach: Przód to strona kamery Przód, Prawo strona kamery Bok.
    Dobre do okładki i zdjęcia na voucher.
  - **Tunel:** sala wokół tunelu w dzień, bez ludzi: trybuna, pufy, bar, kaski i kombinezony. **Zawody:** ta sama sala wieczorem,
    ze stołem sędziów, podium, tablicą wyników i ok. 130 widzami. Ludzie, drużyny i wyniki są wymyślone, znaki tylko nasze.
  - **Kamera w sali:** nie zjedzie pod podłogę ani nie wyjdzie za ścianę. Oddalanie unosi ją ponad salę (do 26 m); dach się wtedy
    otwiera i widać wszystko z góry. Mebel, sprzęt albo widz, który stanąłby przed tunelem, znika w całości, razem z cieniem.
    Tak samo przedsionek; drzwi tunelu zostają.
- **Widok, warstwy:** Szyba, Linie (Sideline, Centreline i Ring), Punkty na ciele, Tor, Śledź.
- **Player:** oś czasu z sylwetką każdego Waypointu, tempo, pętla.
- **„Kierunek”** przy playerze włącza mały plan z góry. Biały grot pokazuje, dokąd flyer leci, a strzałka, gdzie ma klatkę: zielona do
  środka (inface), pomarańczowa do szyby (outface).
- **W widoku Góra** przesuwasz Waypoint po komorze, w Przód i Bok zmieniasz jego wysokość.

## Na telefonie

Scena zajmuje cały ekran, a na dole stoi pasek ikon, ten sam co w [publicznym playerze](player.md).

- **Strzałka w lewym górnym rogu** wraca do ekranu startowego. Na komputerze robi to „Start” w nagłówku panelu.
- **Biblioteka** wysuwa się nad paskiem, a z kafla „Biblioteka” na ekranie startowym jest od razu otwarta. Zwija ją strzałka, pociągnięcie nagłówka w dół, dotknięcie sceny, ta sama ikona albo wybór
  lotu. Po ponownym otwarciu lista stoi tam, gdzie była.
- **Wybór z Biblioteki** pokazuje sam rekord. Pozycja nie trafia na waypoint, a Tor nie wchodzi do otwartej Figury, jak na komputerze.
- **Przegląd:** nad listą stoją Do przejrzenia, Do poprawy, Zatwierdzone i Na stronie, z liczbą rekordów. Ten sam filtr jest na komputerze.
- **„Oceń”** u góry otwiera rząd: Zatwierdź, Do poprawy, Zdjęcie, Na stronie. Po ocenie przycisk pokazuje stan.
  - *Zatwierdź* i *Do poprawy* to oceny dla Ciebie, gość ich nie widzi. Zmiana lotu albo ułożenia cofa rekord do przejrzenia.
  - *Do poprawy* zatrzymuje lot i otwiera **uwagi**. Przewijasz na moment, który jest zły, piszesz albo dyktujesz (mikrofon na klawiaturze)
    i zapisujesz. Uwaga pamięta sekundę i ujęcie kamery, a dotknięcie czasu do niej wraca. Na komputerze uwagi stoją w panelu biblioteki.
  - ✓ załatwia uwagę, × usuwa. Bez otwartych uwag rekord wraca do przejrzenia, a „Zatwierdź” załatwia wszystkie naraz.
  - *Zdjęcie:* ustawiasz kadr palcami, a zdjęcie zostaje okładką na kartę w bibliotece na made4.pl.
  - *Rolka* przypina otwarty lot do rolki z [rozpiski](strona.md#social-media). Ten sam lot może być w kilku. Szkic też można przypiąć:
    po zatwierdzeniu rolka przechodzi na Twoją kopię.
  - *Na stronie* pokazuje rekord wszystkim. Najpierw wymienia, co stanie się widoczne razem z nim. Drugie dotknięcie ukrywa i mówi, co zniknie.
  - Szkic trzeba najpierw zatwierdzić: [„Zatwierdź” robi z niego Twój rekord](film.md#półka-szkice-z-filmu). Z Figurą i Sekwencją kopiują się
    też ich szkice Torów i Figur.
- **Kamera, Sceneria, Warstwy, Awatar, Światło:** ikona otwiera jeden niski rząd opcji. Przekrój i Chmury są w Scenerii, Śledź w Warstwach.
- **Oś czasu** pokazuje się tylko przy ruchu. Przycisk obok niej zmienia tempo: 1×, 0,5×, 0,25×.
- **Rysuj** otwiera [rysowanie na klatce lotu](#rysowanie-na-klatce-lotu).
- Kierunek jest na starcie wyłączony. Skoki po Waypointach i wyciąg z przepisów są tylko na komputerze.

## Rysowanie na klatce lotu

Na omówieniu zatrzymujesz lot i rysujesz na flyerze, co ma zrobić ciało. Na telefonie przycisk „Rysuj” stoi nad osią czasu, na tablecie
i komputerze w górnym rzędzie. Rekord musi być zapisany.

| Narzędzie | Co robi |
| --- | --- |
| Strzałka | od części ciała tam, dokąd ma się ruszyć; środkowy uchwyt wygina ją w łuk. Zaczęta obok ciała pokazuje kierunek lotu |
| Obrót | łapiesz rękę, nogę, biodra, tułów albo głowę i kręcisz w poprzek: powstaje obrót z kątem co 5°. Samo dotknięcie stawia 45° |
| Pisak | linia od ręki |

- **Gesty:** jeden palec rysuje, dwa obracają i przybliżają. Po pierwszym dotknięciu rysikiem rysuje tylko rysik, a palec obraca. Myszą:
  lewy przycisk rysuje, prawy obraca, kółko przybliża.
- **Poprawianie:** dotknięcie strzałki zaznacza ją: uchwyty, podpis (do 40 znaków), kolor, Usuń. „Wyczyść” kasuje cały rysunek z tej klatki.
- **Rysunek znika po wyjściu z lotu**, więc możesz rysować przy kliencie i nic po tym nie zostaje. Ma wtedy przerywaną obwódkę przy numerze.
- **Zachowaj** zapisuje rysunek tej klatki; dalsze zmiany zapisują się już same. Bez sieci czekają i zapisują się, gdy połączenie wróci,
  o ile nie zamkniesz strony.
- **Numery nad osią** to klatki z rysunkami. Dotknięcie przenosi do klatki i kadru, w którym rysunek powstał.
- **Odtwarzanie** staje na każdym rysunku na 3 sekundy. „Rysunki” (na telefonie w Warstwach) chowa je razem z postojami.
- **Po obrocie kamery** strzałki i obroty dalej pokazują ten sam ruch. Pisak jest płaski, więc blednie. „Wróć do ujęcia” przywraca kadr.
- **Po poprawieniu lotu** rysunek idzie za częścią ciała, na której powstał. Zostaje w swojej sekundzie: gdy przesuniesz waypointy
  w czasie, trzeba go narysować na nowo.
- **Kto to widzi:** tylko Ty, także gdy lot jest na stronie. Inny instruktor ma na tym samym locie własne rysunki. Gość nie dostaje nic.
  Rysunki nie wchodzą na okładkę, zdjęcie ani do eksportu wideo.
- Zatwierdzenie szkicu przenosi Twoje rysunki na Twoją kopię. Skasowanie rekordu kasuje też rysunki.

Skróty: **S** strzałka, **O** obrót, **P** pisak, **Ctrl+Z** cofa, **Ctrl+Shift+Z** ponawia, **Delete** usuwa, **Esc** kończy.

## Sekwencje i generator rund

- W Sekwencji krok to Figura. Krok można obrócić, odbić w lustrze i dać mu dolot, a oryginał w bibliotece zostaje bez zmian.
- Lab ostrzega, gdy koniec jednej Figury nie pasuje do początku następnej.
- **Generator rund** (zakładka Sekwencje): wybierasz Pulę i liczbę flyerów, losujesz rundy i „Ułóż Sekwencję”. Zna Dynamic 2-way i 4-way.
  Solo, FS i VFS jeszcze nie.

## Zapis i publikacja

- „Zapisz” ma dwie drogi: „Aktualizuj” swój wczytany rekord albo zapis pod nową nazwą. Cudzy rekord i szkic z filmu zapisujesz jako własny,
  więc oryginał zostaje.
- **Nowy rekord jest nieopublikowany.** „Pokaż na stronie” w okienku zapisu publikuje go. Tor pokaże się dopiero, gdy jego Pozycje też są
  opublikowane.
- Pozycje bazowe da się w panelu zablokować przed usunięciem. Nie usuniesz też rekordu, z którego coś korzysta.

## Co wychodzi na zewnątrz

| Przycisk | Co powstaje |
| --- | --- |
| Eksport wideo | MP4 z aktualnego ujęcia: pion 1080×1920 albo poziom 1920×1080, 30 klatek na sekundę, bez dźwięku. Chrome albo Edge |
| Okładka | kadr rekordu na kartę w bibliotece na made4.pl |
| Zdjęcie na voucher | kadr do druku: pionowy, szeroki albo kwadratowy; trafia do galerii zdjęć w panelu |

## Skróty

| Klawisze | Co robią |
| --- | --- |
| 1, 2, 3… | ujęcia, w kolejności z menu „Widok” |
| Shift+1 do Shift+6 | warstwy |
| Ctrl+Z, Ctrl+Shift+Z | cofnij, ponów |
| Ctrl+S | zapisz to, co edytujesz |
| ← →, z Shiftem | przesuwa zaznaczony Waypoint w czasie o 0,1 albo 0,5 sekundy |
| Delete | usuwa zaznaczone Waypointy |

## Wymiary i zgodność z przepisami

Komora ma 4,267 m średnicy. Linie i Ring stoją według przepisów FAI, startowa Sideline obok drzwi. Szczegóły: [Tunel i komora](../indoor-skydiving/tunel.md#linie-sędziowskie-i-ring).
