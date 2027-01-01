# Gdzie co jest zapisane

Co leży na serwerze, co w repo, a co tylko u Ciebie.

| Co | Gdzie | Uwagi |
| --- | --- | --- |
| Pozycje, Tory, Figury, Sekwencje, Pule | baza PostgreSQL na MyDevil | wspólna dla made4.pl i app.made4.pl |
| Szkice z filmu | ta sama baza, jako Tory konta „szkice-z-filmu” | nieopublikowane; w Labie na półce „Szkice z filmu” |
| Vouchery, zgłoszenia, artykuły, konta, cenniki | ta sama baza | zmieniasz w panelu |
| Okładki, zdjęcia na vouchery, zdjęcia artykułów | pliki na serwerze, `made4.pl/…/public/media` | w bazie jest tylko adres |
| Kod, dokumentacja, szkice z sesji z Claude | [GitHub, RKJO/tunnel.lab](https://github.com/RKJO/tunnel.lab) | szkice z `server/library/film-drafts/` wchodzą do bazy przy wdrożeniu, każdy raz |
| Filmy z lotów | **nigdzie na serwerze** | zostają na Twoim telefonie albo komputerze i w folderze roboczym narzędzia |
| Ustawienia widoku (sceneria, awatar, kask, „Kierunek”) | przeglądarka | na każdym urządzeniu osobno |
| Hasła i klucze | plik `.env` na serwerze i sekrety w GitHubie | nigdy w repo |

## Jak zmiana trafia na stronę

1. Przed wysłaniem na GitHuba testy puszczają się na komputerze. Potem zmiana czeka na osobnej gałęzi jako pull request.
2. Po scaleniu do `main` GitHub puszcza testy, a gdy przejdą, wdraża sam: najpierw app.made4.pl, potem made4.pl. Trwa to kilka minut.
3. Przy wdrożeniu idą migracje bazy, nowe Pozycje bazowe, szkice z filmu, ukryte szkice artykułów i ta dokumentacja.

Modele, sale i samolot mają w adresie skrót zawartości (`src/asset.js`), więc po podmianie pliku przeglądarka od razu pobiera nowy.

Wdrożenie nie kasuje bazy, wgranych zdjęć ani plików `.env`. Krok po kroku i co robić, gdy padnie: [Deploy na MyDevil](../deploy-mydevil.md).

## Kopie

- Kod i dokumentacja: cała historia jest na GitHubie.
- Baza i zdjęcia: aplikacja sama kopii nie robi. Robi się ją ręcznie, `pg_dump` i katalog `media`. Procedura jest w
  [planie biblioteki](../biblioteka/README.md#czyszczenie-bazy-procedura). Przed czyszczeniem albo większą zmianą bazy jest obowiązkowa.

## Dla kolejnych sesji z Claude

- Wiedza o lataniu: [Indoor skydiving](../indoor-skydiving/README.md). Zanim zaczniesz szukać w sieci, zajrzyj tam i do [luk](../indoor-skydiving/luki.md).
- Stan prac i decyzje: [Handoff](../handoff.md) i [Plan](../plan.md).
- Spis treści tej strony to [docs/README.md](../README.md): nowy dokument dopisz tam, inaczej nie będzie go w menu.
- Zmieniasz działanie aplikacji? Popraw w tym samym pull requeście rozdział, który to opisuje.

## Wgrywanie szkiców bez pliku

`npm run wgraj -- <pliki albo katalog>` wysyła [paczkę szkiców](film.md#wgraj-szkice-z-telefonu) prosto do bazy (`POST /api/drafts/`).
`--sprawdz` mówi tylko, co by weszło, a `--plik paczka.json` składa plik do wgrania z telefonu. Żeby Claude mógł to zrobić sam, raz:

1. W panelu, Tokens, dodaj klucz dla konta „szkice-z-filmu”. Tylko to konto: klucz admina mógłby zmienić wszystko.
2. W ustawieniach środowiska Claude wpisz `WIDEO_API_TOKEN` z tym kluczem. Nie wklejaj go w rozmowie.
3. W ustawieniach Claude dodaj `app.made4.pl` do dozwolonych adresów.

Taki klucz dodaje i poprawia szkice. Nie publikuje, nie zatwierdza i nie rusza rekordów innych kont.
