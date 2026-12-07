# Voucher Made4 — ustalenia

Stan na 2026-12-07. Makiety: [Voucher Made4 – makiety](https://claude.ai/artifact/55s5qK1X3EEYskEPb8nXPL)
(artefakt Design, sześć wariantów A–F, ostatnia zmiana 2026-11-21).

## Wybór

- **Wariant F: plakat filmowy z renderem Czarnego** („Made 4 prezentuje… Pierwszy lot z coachem”).
  Część wizualna zatwierdzona przez Rafała 2026-12-07, idzie do druku.
  Do potwierdzenia: w makietach są pliki do druku dla B i F. Przyjmuję F (ostatnio dopracowany,
  rozstrzygnięty kolor koła). Gdyby chodziło o B, zmienić tylko tę sekcję i specyfikację druku.
- Koło za Czarnym: **czerwone** (tak jest w pliku do druku).
- **Koperta czarna**, DL (makieta „F · koperta DL”).
- Dwie wersje: **15 minut** i **10 minut** (przełącznik „minuty” w makietach).

## Specyfikacja druku (z notatek w makietach)

- A4 poziomo, falc C, panele 97 / 100 / 100 mm. Przerywane linie to bigi, nie drukują się.
- F: CMYK na białym kartonie 300 g, pełny zadruk tła, folia soft-touch na zewnątrz. Kolor liczony na FOGRA39.
  Czerwone koło i napis VOUCHER w CMYK (bez folii).
- Każda sztuka ma **własny kod i QR** (druk zmiennych danych). Format kodu jak w makiecie: `K7MX-42QH`,
  QR prowadzi na `made4.pl/v/K7MX42QH`.
- Na druku nie ma ceny.
- Do uzupełnienia przed drukiem: telefon, e-mail, wymagania (wiek od [X] lat, waga do [X] kg).
- Pliki do druku: w notatkach makiet jest ścieżka `docs/voucher-druk/F`, ale tego folderu nie ma
  w repo (2026-12-07). Trzeba je wyeksportować z artefaktu albo przygotować od nowa.

## Treść vouchera (F)

- Usługa: „Pierwszy lot z coachem”: ok. 30 minut przygotowania na ziemi, 10 albo 15 minut w tunelu,
  debriefing z nagraniem, lot w 3D w playerze Made4.
- Miejsce: FlySpot Warszawa albo Katowice. Termin w tunelu rezerwuje Rafał.
- Voucher na okaziciela: można go podarować dalej, nie wymienia się na gotówkę, nie dzieli na części.
- Pole „Ważny do” wypełniane ręcznie (12 miesięcy od wydania, patrz regulamin).
- Regulamin: `made4.pl/voucher/regulamin`. Pomysł: drugi mały QR albo krótszy adres (np. `made4.pl/regulamin-vouchera`)
  obok kodu; decyzja przy przygotowaniu plików do druku.

## Co musi zrobić strona

1. **`/v/<kod>`**: strona realizacji. Pokazuje, czy kod jest ważny, do kiedy, na ile minut, i prowadzi
   do formularza / WhatsAppa z wpisanym kodem. Zbiór kodów w bazie (PostgreSQL): kod, minuty, data wydania,
   data ważności, status (wydany / zarezerwowany / wykorzystany / przedłużony / zablokowany), notatki.
2. **`/voucher/regulamin`**: regulamin vouchera. Szkic: [voucher-regulamin.md](voucher-regulamin.md).
3. Panel admina do wydawania kodów (generowanie partii do druku zmiennych danych), oznaczania
   wykorzystania i przedłużeń.
