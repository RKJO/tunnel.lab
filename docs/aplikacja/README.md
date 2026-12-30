# Aplikacja: przegląd

Made4 to dwie strony na jednej bazie: strona dla klientów i Lab, czyli studio 3D, w którym układasz pozycje i loty. Co jest zrobione
dla flyera, instruktora i admina, i gdzie tego szukać.

## Adresy

| Adres | Co tam jest | Kto wchodzi |
| --- | --- | --- |
| [made4.pl](https://made4.pl/) | strona: zajęcia, dzieci, AFF, biblioteka lotów, artykuły, sklep z voucherami, formularz zgłoszenia | każdy |
| [app.made4.pl](https://app.made4.pl/) | bez logowania [player](player.md), po zalogowaniu [Lab](lab.md) | każdy |
| [/start/](https://app.made4.pl/start/) | ekran po zalogowaniu: kafle Lab (na telefonie Biblioteka), Rolki i Dokumentacja, pod nimi „Dziś” z liczbą spraw, Nowy voucher, Wycena i Panel admina | zalogowani, każdy widzi swoje; kto ma tylko Lab, wchodzi do niego od razu |
| [/start/dzis/](https://app.made4.pl/start/dzis/) | [„Dziś”](vouchery.md#ekran-dziś): sprawy do załatwienia | kto prowadzi vouchery albo zgłoszenia |
| [/admin/](https://app.made4.pl/admin/) | [panel](vouchery.md): vouchery, sklep, zgłoszenia, artykuły, biblioteka, konta | role z tabeli niżej |
| [/wycena/](https://app.made4.pl/wycena/) | kalkulacja oferty lotów z coachingiem, PDF przez druk | admin |
| [/dokumentacja/](https://app.made4.pl/dokumentacja/) | ta dokumentacja | admin |

## Kto co może

Konta zakłada admin w panelu. Samodzielnej rejestracji nie ma. Logowanie hasłem albo Google (Google tylko łączy się z kontem, które już
jest).

| Rola | Co może |
| --- | --- |
| Gość | player i to, co opublikowane |
| Instruktor | Lab: tworzy i zmienia własne rekordy, cudze kopiuje do siebie |
| Instruktor z voucherami | to samo i generator voucherów; widzi tylko swoje vouchery |
| Redaktor biblioteki | zakładka Biblioteka w panelu: Pozycje, Tory, Figury, Sekwencje, Pule, kategorie |
| Admin | wszystko, w tym konta, sklep, faktury, wycena i dokumentacja |

## Rozdziały

- [Lab](lab.md): pozycja ciała, Tor, Waypoint, Szyk, Sekwencja, generator rund, eksport.
- [Player](player.md): co widzi oglądający i jak działają linki.
- [Z filmu do szkicu](film.md): jak z nagrania powstaje Tor, półka „Szkice z filmu”, wzorcowa linia Snake'a.
- [Strona made4.pl](strona.md): podstrony, artykuły, „Kiedy lecimy?”, biblioteka.
- [Vouchery, zgłoszenia i wycena](vouchery.md): od zamówienia do lotu i faktury.
- [Gdzie co jest zapisane](dane.md): baza, pliki, filmy, kopie, wdrożenie.

Słowa, których używa Lab (Pozycja, Tor, Waypoint, Figura, Sekwencja, Pula): [Słownik](../indoor-skydiving/slownik.md#słowa-w-labie).
