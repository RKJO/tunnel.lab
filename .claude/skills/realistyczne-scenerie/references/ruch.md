# Animacja wejścia i ruch kamery

- **Czysta funkcja czasu.** `stan(T)` dla kamery, bohatera, pojazdu i świata, bez sumowania klatek. Wtedy działa pauza, test i ten sam zrzut za każdym razem.
  Krok zegara przytnij (0,1 s), żeby zacięcie nie przeskoczyło najważniejszej chwili.
- **Bohater stoi, świat się rusza.** Trzymaj go tam, gdzie zacznie się właściwa scena; pojazd, tło i kamera liczą się względem niego.
- **Koniec = początek zwykłego widoku.** Ostatnia próbka to dokładnie kadr i poza, które przejmuje użytkownik, z wyrównaną prędkością tła.
  Ścieżkę kamery mieszaj z kadrem końcowym we współrzędnych walcowych, wtedy działa dla każdego wybranego ujęcia.
- **Punkty kluczowe kamery:** czas, azymut, odległość (interpoluj logarytm), wysokość, cel, pole widzenia. Monotoniczny Hermite, nie Catmull-Rom: ten przestrzela.
- **Fizyka jako punkt wyjścia**, skrócenia świadome i zapisane. Skok: opór kwadratowy, `k = g / v∞²`.
- **Poza z kilku kluczy** (stoi, ugięcie, odbicie, lot), orientacja ciała osobno, z kierunku wiatru albo ruchu.
- **Drobny ruch:** trzęsienie z trzech sinusów, mocniejsze blisko silników, zero przed oddaniem kamery.
- **Zawsze:** „Pomiń” (zasłona w kolorze tła, bez przewijania), `prefers-reduced-motion` bez animacji, brak pliku = brak animacji, nie błąd.
- **Testy:** ciągłość między klatkami 1/60 s, koniec równy kadrowi, kamera nigdy w bryle, pion i poziom.
