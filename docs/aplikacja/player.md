# Player

To, co widzi oglądający: flyer w komorze na cały ekran, na telefonie i na komputerze. Bez logowania i bez edycji.

Przeglądarka bez grafiki 3D pokazuje zamiast sceny krótkie wyjaśnienie i przycisk „Wróć do biblioteki”.

## Co można zrobić

- **Obrócić i przybliżyć** scenę, odtworzyć i przewinąć lot. Na telefonie jeden palec obraca, dwa przybliżają i przesuwają.
  Na komputerze lewy przycisk myszy obraca, kółko przybliża, prawy przesuwa.
- **Na start** widać cały tunel. Zmiana scenerii zostawia kamerę tam, gdzie ją ustawiłeś. Dotknięcie „Swobodna” wraca do całego tunelu.
- **Nic nie zasłania tunelu.** Mebel albo widz, który stanąłby przed nim, znika.
- **Z góry:** oddal dwoma palcami albo przesuń palcem w dół. W Tunelu i Zawodach dach się otwiera i widać całą salę.
- **Kamera:** Swobodna, Przód, Bok, Góra oraz dwie sędziowskie, Sideline i Centreline.
- **Sceneria:** Tunel, Studio, Zawody albo Niebo. W Studiu ikona Światło ma też suwaki dla każdej strony. W Niebie jest przycisk **Samolot**,
  domyślnie wyłączony. Włączony od razu puszcza 12-sekundowe ujęcie i powtarza je przy każdym przełączeniu na Niebo: nadlatuje czarny Skyvan z czerwonym
  ogonem, lampka w bramie zmienia się na zieloną, a Skydiver, za którym patrzą trzej skoczkowie w kabinie, wychodzi tylną bramą i od początku leci swój Tor, a kamera wraca do kadru sprzed
  przełączenia. **Pomiń** albo Esc kończy ujęcie, drugie dotknięcie **Samolotu** je wyłącza, a przeglądarka to pamięta. Ujęcia nie ma przy kilku flyerach, w filmie
  i eksporcie ani gdy telefon ma włączone ograniczanie ruchu. **Jak działa** prowadzi po częściach tunelu i pokazuje obieg powietrza.
- **Warstwy:** Szyba, Linie, Strugi, Tor i Kierunek, czyli plan z góry ze strzałką, gdzie flyer ma klatkę. Kierunek i Strugi widz włącza sam.
  **Strugi** pokazują, jak powietrze opływa ciało: cienkie nitki dymu są ciemnoniebieskie tam, gdzie ciało odgina strugę, a flyera znosi w przeciwną stronę.
  To przybliżenie z kształtu ciała, nie pomiar. Nie ma ich w Niebie ani w „Jak działa”. W Figurze każdy flyer ma własny dym, bez wpływu na sąsiada.
- **Światło:** suwak mocy światła w komorze, 25–250%. Przeglądarka widza go pamięta. W Niebie ukryty.
- **Awatar:** czarny, czerwony albo manekin. Kask to Cookie, chyba że w tej przeglądarce wybrano Sky w Labie. W Niebie zawsze skydiver.
- **Biblioteka** albo **Tory:** lista tego, co można obejrzeć dalej.
- **„Umów zajęcia”** prowadzi do formularza na made4.pl i zapisuje, z którego lotu ktoś przyszedł.

## Linki

| Adres | Co otwiera |
| --- | --- |
| `app.made4.pl/?pose=…` | Pozycję i Tory, które się od niej zaczynają |
| `app.made4.pl/?track=…` | Tor |
| `app.made4.pl/?figure=…` | Figurę |
| `app.made4.pl/?sequence=…` | Sekwencję |
| `app.made4.pl` | całą opublikowaną bibliotekę |

- Adres zmienia się razem z wyborem, więc skopiowany link prowadzi do tego, co widać.
- Wklejony na WhatsAppie albo w social mediach link pokazuje nazwę i obrazek.
- Zły albo skasowany adres nie jest ślepy: player mówi, że tego lotu już nie ma, i otwiera bibliotekę.
- `&player=1` na końcu pokazuje widok oglądającego także zalogowanemu. Takie linki są na made4.pl.

## Po angielsku

- Adres z `&lang=en` pokazuje player po angielsku. Takie linki są na [made4.pl/en/](https://made4.pl/en/). Bez tego player jest po polsku.
- Przełącznik EN / PL w górnym pasku przeładowuje ten sam lot w drugim języku.
- „Wróć” i „Book a session” prowadzą wtedy na angielską stronę.
- Nazwy lotów zostają takie, jak je wpisałeś w Labie. Studio i strona logowania są po polsku.
- Nowy napis w playerze: owiń go w `t('…')` i dopisz angielski w `src/i18n/en.js`. Pilnuje tego test `src/i18n.test.mjs`.

## Co się tu pojawia

Tylko rekordy opublikowane. Figura albo Tor z ukrytą Pozycją nie pokażą się wcale, żeby nikt nie zobaczył lotu w złej sylwetce.
Szkice z filmu są nieopublikowane, więc gość ich nie widzi.

Siłę wiatru dla wszystkich oglądających ustawia admin: panel, Biblioteka, „Ustawienia publicznego playera”.
