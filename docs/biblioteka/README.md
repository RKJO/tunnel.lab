# Biblioteka Laba: plan układu

Stan na 24.12.2026. Właściciel zaakceptował układ podglądu i grafiki, ale chce go jeszcze przeczytać i przemyśleć.
**Przed sesją pytań nie zaczynamy pracy na bazie.** Social media: [`../social/`](../social/).

- Podgląd: [`podglad/`](podglad/) (`index.html` czyta `dane.json`, więc otwieraj przez serwer: `python3 -m http.server`).
- Ten sam podgląd online: https://claude.ai/artifact/Nh46SgUBupfd5Fh1EPZ4TB (prywatny).
- Arkusz do odhaczania, 330 rekordów: https://claude.ai/artifact/AJouPreW8wmpwi2MGZTj7M (prywatny).
- Loty do nagrania w tunelu: [`nagrania.md`](nagrania.md).
- Wiedza o lataniu: [`../indoor-skydiving/`](../indoor-skydiving/).

## Ustalenia właściciela

- Pozycja to lot w miejscu. Tor to ruch w tej pozycji. Tranzycja i layout to Figury. Figura zawsze ma Tory.
- Sekwencja to zbiór Figur z konektorami. Drobne poprawki w Sekwencji nie zmieniają oryginału.
- Pule idą od najmniejszej liczby osób: Dynamic Solo, 2-way, 4-way; FS i VFS 2-way, 4-way.
- Claude generuje wszystko, co potrafi, właściciel poprawia.
- Podgląd może potem trafić na stronę dla klientów i być podstawą social mediów.
- Zgoda na usunięcie z biblioteki wszystkiego poza tym, co opublikowane, na zmianę układu i migrację bazy. Warunek: najpierw kopia.

## Układ

| Poziom | Ile | Jak podzielone |
|---|---|---|
| Pozycje | 4 główne i drzwi | warianty (mantis, daffy, shelf, knee fly) i sylwetki pomocnicze pod Pozycją |
| Tory | 28 podstawowych | pod Pozycją, od której się zaczynają |
| Figury | 278 | Nauka 26, Dynamic 98 (38, 30, 30), FS 74 (36, 38), VFS 80 (42, 38) |
| Sekwencje | 14 | nauka 6, rundy 8 |

Szacunek, kto zaczyna (Tory podstawowe i Figury, 306): skrypt 56, szkic do poprawy 243, właściciel 7.

## Konektory

Nazwy robocze, do decyzji.

| Nazwa | Po polsku | Co robi | Dziś w `src/anim/sequence.js` |
|---|---|---|---|
| Direct | połączenie wprost (dawniej styk) | ta sama pozycja i miejsce | działa: krok bez `pinned` dosuwa się do końca poprzedniego |
| Reposition | zmiana miejsca (dawniej dolot) | ta sama pozycja, inne miejsce, podany czas | działa jako `lead` przy kroku `pinned` |
| Missing transition | brakuje tranzycji | pozycje się nie zgadzają, trzeba wstawić Figurę | jest ostrzeżenie `orientation`, brak podpowiedzi |
| Regroup | przegrupowanie (dawniej przelot) | FS i VFS: każda osoba na swoje miejsce | tylko po prostej, bez sprawdzania kolizji |

Poprawki w kroku: `mirror`, `rotate`, `local`.

## Kolejność

1. Belly i Back: 10 Torów, 9 Figur
2. Head up i Head down: 8 Torów, 6 Figur
3. Carving, layouty i orbity: 10 Torów, 11 Figur
4. Dynamic Solo: 38 Figur, pierwsza runda już z 8
5. Dynamic 2-way: 30 Figur
6. Dynamic 4-way: 30 Figur
7. FS 2-way i 4-way: 74 Figury, po chwytach
8. VFS 2-way i 4-way: 80 Figur, po chwytach

## Co dopisać w Labie

- [ ] Import Figur i Sekwencji z pliku. Dziś są tylko `import_poses` i `import_clips`. Import dodaje nowe rekordy i nie rusza poprawionych.
- [x] Układ biblioteki w studiu jak w podglądzie (drzewo, pule; bez Wariantów i sylwetek pomocniczych osobno: czekają na oznaczenie).
- [ ] Układ biblioteki na made4.pl. Dziś `server/www/home.py` wrzuca wszystkie Figury do jednej listy po nazwie.
- [ ] Oznaczenie „pomocnicza” dla Pozycji i ukrycie Torów należących do Figur. Tor wymaga opublikowanych Pozycji, a publikacja Figury publikuje jej Tory, więc bez tego oba trafią na publiczną listę.
- [ ] Konektor widoczny między krokami Sekwencji, z podpowiedzią.
- [ ] Generator rund Solo, potem FS i VFS (`Pool` zna tylko Snake, Vertical i Mixer).
- [ ] Chwyty między osobami.

## Czyszczenie bazy: procedura

Zgoda jest, ale start dopiero po sesji pytań. Made4 i studio mają wspólną bazę.

1. Kopia: `pg_dump` całej bazy i katalog `media/covers/`. Pobrać poza serwer i sprawdzić odtworzenie na lokalnej bazie.
2. Próba na sucho: lista rekordów do usunięcia (typ, slug, autor, data). Właściciel ją przegląda.
3. Zostaje wszystko z `published=True` i to, z czego korzysta. Publicznie widać: `belly-neutral`, `back-neutral`, `sit-neutral`, `head-down-neutral` i Tor `hd-outface-carving`. Ten Tor używa Pozycji `hd-outface`, która nie jest publiczna: nie usuwać.
4. Usuwanie w jednej transakcji: Sekwencje, Figury, Tory, Pozycje.
5. Migracja i import szkiców partii 1. `import_poses --if-empty` nie wskrzesi usuniętych Pozycji, bo baza nie będzie pusta.

## Pytania na wspólną sesję

### Nazwy

- [ ] Direct, Reposition, Regroup i Missing transition: zostają, czy wolisz inne? Regroup może też nazywać się Inter, ale w przepisach FS inter to ruch w środku bloku.
- [ ] Nazwa główna po polsku i angielska pod spodem, czy odwrotnie?

### Pozycje

- [ ] Cztery główne, a mantis, daffy, shelf i knee fly jako warianty pod nimi. Pasuje?
- [ ] Head down na wzór: proste nogi szeroko, jak w IBA, czy zgięte kolana, jak dziś w Labie?

### Tory

- [ ] Flare i carve switch: Tory czy Figury?
- [ ] Czy carving wolny i szybki to jeden Tor, czy dwa?

### Tor, Figura czy Sekwencja

Rekomendacja Claude z 30.12.2026, do rozmowy:

| Poziom | Zasada | Przykłady |
|---|---|---|
| Tor | jeden ruch, bez zmiany pozycji i strony (inface albo outface) | carving head up inface, przód i tył, obrót w miejscu |
| Figura | jeden manewr z nazwą, początkiem i końcem; pozycja i strona mogą się zmieniać | carving z inface na outface, layout, tranzycja, **cały Snake** |
| Sekwencja | kilka Figur po kolei, z których każda ma sens osobno | runda, albo wejście, Snake i przejście |

Snake jako Figura, bo w przepisach ma jeden kod (S-1) i jest jednym elementem rundy, a runda to w Labie Sekwencja Figur. Gdyby
Snake był Sekwencją, runda musiałaby być Sekwencją Sekwencji, czego Lab i generator rund nie umieją.

- [ ] Snake: Figura czy Sekwencja? Właściciel skłania się ku Sekwencji.
- [ ] Carving head up bez zmiany strony: Tor czy Figura? Właściciel skłania się ku Figurze.

### Figury i pule

- [ ] FS 2-way: z jakiej puli losuje Flyspot? FAI jej nie ma, dziś jest tu AXIS.
- [ ] VFS 2-way: robimy od razu czy później?

### Sekwencje

- [ ] Które łączenia lata się najczęściej na zajęciach?
- [ ] Jak ma wyglądać chwyt w FS: widoczny punkt styku rąk czy sama odległość?

### Czyszczenie i przebudowa bazy

- [ ] Zostaje to, co opublikowane: cztery pozycje i Tor hd-outface-carving. Ten Tor potrzebuje ukrytej Pozycji hd-outface, więc ona też powinna zostać. Zgoda?
- [ ] Co ze szkicami z filmów i rekordami innych instruktorów, jeśli są w bazie?

### Widok dla klienta

- [ ] Co klient widzi: samo to, co gotowe, czy także listę „wkrótce”?

## Skąd są pliki

`generator/dane.py` to treść (ta sama co w arkuszu), `dane_lab.py` robi z niej `podglad/dane.json`, a `sylwetki.mjs` rysuje sylwetki
z naszego szkieletu (wymaga `npm ci`). Wiedzę o lataniu od 26.12.2026 poprawia się wprost w rozdziałach
[`docs/indoor-skydiving/`](../indoor-skydiving/README.md), nie w `dane.py`.
