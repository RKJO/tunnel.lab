from django.conf import settings
from django.utils import translation


class CookieLanguageMiddleware:
    """
    Język z ciasteczka przełącznika PL/EN (`set_language`), inaczej `LANGUAGE_CODE`.

    Celowo bez `Accept-Language` (w odróżnieniu od `LocaleMiddleware`): przeglądarka po angielsku
    nie ma dostać angielskich stron, zanim aplikacja jest przetłumaczona (PRODUCT.md) — język
    wybiera człowiek przełącznikiem, nie nagłówek.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        lang = request.COOKIES.get(settings.LANGUAGE_COOKIE_NAME)
        if lang not in dict(settings.LANGUAGES):
            lang = settings.LANGUAGE_CODE
        translation.activate(lang)
        request.LANGUAGE_CODE = lang
        response = self.get_response(request)
        response.headers.setdefault("Content-Language", lang)
        return response
