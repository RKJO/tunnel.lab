# Vouchery, zgłoszenia i wycena

Od zamówienia do lotu i faktury. Wszystko jest w [panelu](https://app.made4.pl/admin/), a codzienne sprawy na ekranie
[„Dziś”](https://app.made4.pl/start/dzis/).

## Ekran „Dziś”

Wchodzi się z ekranu startowego, który pokazuje też, ile spraw czeka. Pokazuje jedną sprawę naraz i kolejkę następnych:

1. opłacone vouchery, których jeszcze nie wysłano,
2. nowe zgłoszenia ze strony, z gotową odpowiedzią na WhatsApp,
3. loty, które już się odbyły i trzeba je odhaczyć,
4. zamówienia czekające na wpłatę.

Obok są najbliższe loty. Aktywację i zmianę stanu zgłoszenia da się od razu cofnąć.

## Skąd bierze się voucher

| Droga | Jak działa |
| --- | --- |
| **Sklep na stronie** | klient wybiera kartę, minuty i życzenia i dostaje mailem dane do przelewu, a na stronie zamówienia także kod QR do aplikacji banku; po wpłacie aktywujesz voucher |
| **Generator w panelu** | „Nowy voucher”: do 20 naraz, od razu aktywne albo czekające na wpłatę |

- **Okazje:** bez okazji, dla dziecka, urodziny, przed AFF, dla dwojga. „Dla dwojga” to jeden kod na dwie osoby.
- **Karty** to wzory z repo i własne karty z panelu ze zdjęciem z Laba („Zdjęcie na voucher”).
- **Cennik, konto do przelewu i treść maili** ustawiasz w „Sklep z voucherami”. Tam też włącza się sprzedaż na stronie.

## Stany vouchera

| Stan | Co znaczy |
| --- | --- |
| nieaktywny | czeka na wpłatę; kod jeszcze nie działa |
| aktywny | można umówić lot |
| umówiony | ma datę, godzinę i miejsce lotu |
| wykorzystany | po locie |
| anulowany | nieważny |

- **„Sprawdź voucher”:** wpisujesz kod z kartki i od razu umawiasz lot albo go odhaczasz.
- **Strona vouchera** (`made4.pl/v/KOD`, ten sam adres co w kodzie QR) pokazuje obdarowanej osobie kartę, życzenia, prośbę o termin, a po
  umówieniu datę i plik do kalendarza.
- **Kupujący** może poprawić kartę, imię i życzenia na stronie zamówienia, dopóki lot nie jest umówiony.
- **Druk:** A4 z przeglądarki, na drukarkę albo do PDF.

## Co dzieje się samo

- Mail z danymi do przelewu po zamówieniu.
- Przypomnienie 30 dni przed końcem ważności.
- Raz w miesiącu mail z listą faktur do wystawienia.
- Usuwanie zgłoszeń po 12 miesiącach i nieopłaconych zamówień ze strony po 60 dniach.

Zadania w cronie są opisane w [Deploy na MyDevil](../deploy-mydevil.md).

## Faktury

Aplikacja nie wystawia faktur i niczego nie wysyła do mBanku ani KSeF. Zbiera dane kupującego i kwoty, a Ty przepisujesz je do programu
i odhaczasz „wystawiona”.

## Wycena

[/wycena/](https://app.made4.pl/wycena/) liczy ofertę lotów z coachingiem: koszt tunelu, Twoja stawka i marża. Klient dostaje PDF z druku,
bez kosztu i marży. Stawki są w panelu, „Cennik wyceny”.

## Kto co widzi

Instruktor z voucherami widzi tylko swoje vouchery, a cudzy kod pokazuje mu sam stan. Sklep, faktury, wycenę i wszystkie vouchery widzi
admin. Role: [Przegląd](README.md#kto-co-może).
