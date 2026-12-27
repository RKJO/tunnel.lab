"""Pięć okazji na nowych kartach (wzory „pełny obraz” i „Tor”): to dane, szablon jest jeden,
templates/www/voucher_druk/karta.html. Obraz to plik static/www/voucher/okazje/<okazja>.webp
(1480 × 826 albo większy w tych proporcjach; imię stoi na górnych 45%, figura niżej), a linia
lotu <okazja>-tor.svg, z kawałkami rysowanymi przed literami w <okazja>-tor-przod.svg; żeby
zmienić obraz, wystarczy podmienić plik."""

OCCASIONS = {
    "any": {
        "title": "Pierwszy lot w tunelu",
        "text": "Bez okazji też można. Nie trzeba umieć latać.",
    },
    "kid": {
        "title": "Pierwszy lot dziecka",
        "text": "Do komory wchodzi też instruktor, a rodzic patrzy zza szyby. Od 3. roku życia.",
    },
    "birthday": {
        "title": "Urodziny w powietrzu",
        "text": "Prezent, który się przeżywa. Nie trzeba umieć latać.",
    },
    "aff": {
        "title": "Zanim wyskoczysz",
        "text": "Stabilna pozycja i obroty w tunelu, zanim zrobisz to na 4000 metrów.",
    },
    "pair": {
        "title": "Lot dla dwojga",
        "text": "Latacie na zmianę: jedno w powietrzu, drugie przy szybie.",
    },
}

# Karty dziecka: wzór → tytuł. Ilustracje to static/www/voucher/dzieci/, a imię rysuje dzieci.js.
KID_CARDS = {
    "warkocze": "Peleryna na\u00a0wiatr!",
    "bohater": "Peleryna na\u00a0wiatr!",
    "lotnicy": "Start prosto w\u00a0górę!",
    "litery": "Bilet na latanie!",
}
