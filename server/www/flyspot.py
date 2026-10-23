"""
Wolne terminy z nieoficjalnego API FlySpot (`be.flyspot.com`), tylko odczyt.

Opis API, nagłówki i znaczenie pól: docs/kiedy-lecimy-flyspot.md. API nie jest nasze i może
zmienić się bez uprzedzenia, dlatego każdy błąd sieci albo kształtu odpowiedzi to `FlySpotError`
z wpisem w logu, a strona chowa wtedy kalendarz i zostawia sam formularz.
"""
import json
import logging
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

CACHE_SECONDS = 5 * 60
# Awaria też zostaje zapamiętana: bez tego każde wejście na stronę w czasie awarii czekałoby
# `TIMEOUT` sekund na FlySpot i zajmowało proces Passengera.
ERROR_SECONDS = 60
TIMEOUT = 5
# Poniżej tylu wolnych minut w półgodzinnym slocie pokazujemy „ostatnie miejsca”. Spec mówi
# „ok. 10”, ale przy 10 etykieta wisiała na 9 z 13 slotów (23.10) i przestawała cokolwiek znaczyć.
ALMOST_FULL = 5
USER_AGENT = "made4.pl/1.0 (+https://made4.pl)"


class FlySpotError(Exception):
    pass


def _post(path, payload):
    """Jedyne miejsce z siecią: POST z JSON-em, odpowiedź jako obiekt Pythona."""
    request = Request(
        settings.FLYSPOT_URL + path,
        data=json.dumps(payload).encode(),
        headers={
            "content-type": "application/json",
            "accept": "application/json",
            # Bez tego nagłówka API odpowiada 400.
            "x-format": "Flyspot",
            # Cloudflare przed API odrzuca domyślny podpis `Python-urllib` (403, błąd 1010).
            # Przedstawiamy się wprost jako strona, bez udawania przeglądarki.
            "user-agent": USER_AGENT,
        },
        method="POST",
    )
    with urlopen(request, timeout=TIMEOUT) as response:
        return json.load(response)


def _base():
    return {
        "offerId": settings.FLYSPOT_OFFER_ID,
        "offerVariantId": settings.FLYSPOT_OFFER_VARIANT_ID,
        "locationId": settings.FLYSPOT_LOCATION_ID,
        "basketItemId": None,
        "offerVariantProducts": [{"id": settings.FLYSPOT_PRODUCT_ID, "quantity": 1}],
    }


def _cached(key, fetch):
    """`fetch()` przez cache; wyjątek z sieci albo z kształtu odpowiedzi → `FlySpotError`."""
    key = f"flyspot:{settings.FLYSPOT_OFFER_ID}:{key}"
    result = cache.get(key)
    if result is None:
        if cache.get(f"{key}:error"):
            raise FlySpotError(key)
        try:
            result = fetch()
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
            logger.warning("FlySpot: %s", key, exc_info=True)
            cache.set(f"{key}:error", True, ERROR_SECONDS)
            raise FlySpotError(key) from error
        cache.set(key, result, CACHE_SECONDS)
    return result


def days(start, end):
    """Dni z zakresu: `[{"date": "2026-10-23", "available": True}]`."""

    def fetch():
        payload = {**_base(), "startDate": start.isoformat(), "endDate": end.isoformat()}
        return [
            {"date": day["date"], "available": day["status"] == "Available"}
            for day in _post("/calendars/days", payload)["days"]
        ]

    return _cached(f"days:{start}:{end}", fetch)


def slots(day):
    """Wolne półgodzinne sloty dnia, bez cen FlySpot (decyzja 23.10)."""

    def fetch():
        payload = {**_base(), "date": day.isoformat()}
        return [
            {
                "from": slot["from"][:5],
                "to": slot["to"][:5],
                "freeMinutes": slot["availableMinutes"],
                "almostFull": slot["availableMinutes"] < ALMOST_FULL,
                "event": None if slot["eventKind"] == "None" else slot["eventKind"],
            }
            for slot in _post("/calendars/days/slots", payload)
            if slot["isAvailable"]
        ]

    return _cached(f"slots:{day}", fetch)
