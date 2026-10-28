from django.http import HttpResponsePermanentRedirect


def strip_www(get_response):
    """
    `www.made4.pl/…` → `made4.pl/…` (301), ze ścieżką i parametrami: jedna kopia strony dla
    Google i jeden host dla ciasteczek. docs/deploy-mydevil.md przewidywał to w panelu
    (`devil www add … redirect`), ale www na produkcji odpowiadał 200 jako druga kopia.
    """

    def middleware(request):
        host = request.get_host()
        if host.startswith("www."):
            return HttpResponsePermanentRedirect(f"{request.scheme}://{host[4:]}{request.get_full_path()}")
        return get_response(request)

    return middleware
