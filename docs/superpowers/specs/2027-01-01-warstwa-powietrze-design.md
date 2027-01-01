# Warstwa „Strugi”

**Data:** 2027-01-01 · **Gałąź:** `claude/strugi-powietrza` · **Prośba właściciela:** pokazać, jak powietrze układa się na ciele flyera i jak może wpłynąć na tor lotu, bez psucia tego, co już jest

## Co widać

- W całym tunelu bardzo delikatne, proste smugi. Przy flyerze cienkie, równe nitki opływają ciało i robią się ciemnoniebieskie (`#14349c`) tam, gdzie
  ciało odgina strugę. Nad ciałem bieleje i się rozwiewa.
- Flyera znosi w stronę przeciwną do tej, w którą odrzuca powietrze.
- To przybliżenie z kształtu ciała, nie symulacja przepływu i nie pomiar. Kolor oznacza odgięcie strugi, nie siłę.

## Przełącznik

- „Strugi” w Warstwach, w publicznym playerze i w studiu, **domyślnie wyłączone**. Po angielsku „Airflow”.
- Działa dla Pozycji, Torów i kilku flyerów naraz. Nie ma go w Niebie ani w Przekroju. Przy wejściu do tunelu dym się nie rysuje.
- Wybór nie jest zapamiętywany między wizytami, tak jak „Szyba”.
- Eksport filmu i zdjęcie pokazują dym, jeśli warstwa jest włączona.

## Podejścia

1. **Liczenie na bieżąco w przeglądarce (wybrane).** Bez bazy i plików, działa od razu dla każdej Pozycji i każdego Toru. Kosztuje kilka ms na klatkę na flyera.
2. Zapis policzonych strug w bazie. Lżej dla telefonu, ale każda zmiana Pozycji wymaga przeliczenia. Odłożone.
3. Prawdziwa symulacja przepływu. Najwierniejsza, ale za ciężka dla przeglądarki. Odrzucone.

## Budowa

Jeden PR (decyzja właściciela 01.01). `airflow.js` liczy drogi strug i ma test: strugi nie wchodzą w ciało, wynik nie zależy od kolejności
czasów, pochylone ciało odrzuca powietrze we właściwą stronę. `Airflow.jsx` rysuje, `Scene.jsx` podłącza (`showAir`), przycisk jest
w `ViewerShell.jsx` i `CameraStrip.jsx`.

## Kiedy gotowe

- Warstwa wyłączona: żadnego jej elementu w scenie, tyle samo wywołań rysowania co dziś.
- Klikanie w ciało i uchwyty działają przy włączonej.
- Film, „Jak z filmu”, okładka, zdjęcie i pętla Toru wyglądają dobrze.
- Testy jednostkowe i pełne e2e przechodzą. Telefon od razu dostaje rzadsze strugi; płynność na prawdziwym telefonie ocenia właściciel po wdrożeniu.

## Poza zakresem

Swobodny lot z fizyki, zapis w bazie, siły w liczbach. W Figurze dym jednego flyera nie omija drugiego.
