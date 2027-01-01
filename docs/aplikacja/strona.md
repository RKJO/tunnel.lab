# Strona made4.pl

Strona dla klientów: co robisz, jak wygląda lot w 3D i jak się umówić. Treść stałych podstron jest w szablonach w repo, artykuły i karty
zmieniasz w panelu.

## Podstrony

| Adres | Co tam jest |
| --- | --- |
| [/](https://made4.pl/) | film na wejściu, „Zobacz w 3D”, zajęcia, „Podaruj lot”, pytania i formularz „Kiedy lecimy?” |
| [/zajecia-indywidualne/](https://made4.pl/zajecia-indywidualne/) | jak wyglądają zajęcia |
| [/dzieci/](https://made4.pl/dzieci/) | pierwszy lot dziecka, ile minut, co gdy się boi |
| [/przygotowanie-do-aff/](https://made4.pl/przygotowanie-do-aff/) | tunel przed kursem spadochronowym |
| [/biblioteka/](https://made4.pl/biblioteka/) | wszystkie opublikowane pozycje i loty; karta otwiera [player](player.md) |
| [/artykuly/](https://made4.pl/artykuly/) | artykuły |
| [/o-mnie/](https://made4.pl/o-mnie/) | o Tobie |
| [/voucher/kup/](https://made4.pl/voucher/kup/) | sklep: [vouchery](vouchery.md) |
| [/polityka-prywatnosci/](https://made4.pl/polityka-prywatnosci/) | prywatność |

## Po angielsku

- Po angielsku są dwie strony: [/en/](https://made4.pl/en/) (główna z formularzem) i [/en/library/](https://made4.pl/en/library/) (biblioteka).
  Przełącznik PL/EN stoi w górnym pasku. Bez przełączenia strona jest po polsku, także w angielskiej przeglądarce.
- Player 3D otwarty ze strony angielskiej jest po angielsku ([Player](player.md#po-angielsku)).
- Po polsku zostają: podstrony zajęć, „O mnie”, artykuły, polityka prywatności i sklep z voucherami. Voucher po angielsku
  zamawia się przez WhatsApp.
- Nazwy pozycji, lotów i kategorii biorą się z Laba, tak jak je wpiszesz.
- Angielskie teksty są w `server/locale/en/`. Zmieniasz polski napis w szablonie? Popraw też angielski i uruchom `manage.py compile_po`.

## „Kiedy lecimy?”

- Strona pokazuje wolne godziny z FlySpot Warszawa, a klient wybiera termin i zostawia imię i telefon. To prośba o termin, nie rezerwacja.
- Terminy pochodzą z nieoficjalnego API FlySpotu, tylko do odczytu, i odświeżają się co 5 minut. Gdy API nie odpowiada, znika kalendarz,
  a formularz zostaje. Szczegóły: [Kiedy lecimy](../kiedy-lecimy-flyspot.md).
- Zgłoszenie trafia do panelu i na ekran [„Dziś”](vouchery.md#ekran-dziś).

## Biblioteka i „Zobacz w 3D”

- Na stronę trafia to, co w Labie ma „Pokaż na stronie”. Które karty stoją na głównej i w jakiej kolejności, ustawiasz w panelu przy rekordzie.
- Obrazek karty to okładka z Laba, przycisk „Okładka”.
- Serce pod kartą liczy polubienia, bez logowania.

## Artykuły

- Piszesz w panelu, w Markdownie: tytuł, wstęp, treść, zdjęcia, oferta, do której artykuł pasuje. Bez „opublikowany” nikt go nie widzi.
- Teksty z repo (`server/www/content/`) wchodzą do panelu przy wdrożeniu jako ukryte szkice, więc sam decydujesz, kiedy je pokazać.
- Artykuł z wybraną ofertą pokazuje się też na jej podstronie.
- Link „Artykuły” w menu pojawia się z pierwszym opublikowanym artykułem, tylko na polskich stronach.

## Social media

- Po zalogowaniu kafel „Rolki” ([/start/social/](https://app.made4.pl/start/social/)) pokazuje rozpiskę: zrobione i czekające na
  wrzucenie, zaplanowane, opublikowane.
- Kliknięty wpis otwiera się w panelu: tam zmieniasz stan, datę, notatkę i wklejasz linki do Instagrama i TikToka. „Dodaj” zakłada nowy.
- Przy zaplanowanej rolce widać jej loty z Biblioteki i ich ocenę albo „Brak lotu”, a u góry, ilu rolkom brakuje zatwierdzonego lotu.
  Lot przypina się w [Labie na telefonie](lab.md#na-telefonie), a dotknięty tutaj otwiera się w Labie.
- Na start jest 13 rolek z [planu](../social/README.md), wszystkie jako zaplanowane, bez dat.
- Nic nie publikuje się samo. Widzi to tylko admin.

## Skąd są teksty

Wzorce, cytaty i zasady tonu: [Teksty-wzorce](../teksty-wzorce.md). Plan i decyzje o stronie: [Strona](../strona-www.md).
