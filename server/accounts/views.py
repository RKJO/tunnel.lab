from django.contrib.auth.views import LoginView
from django.core.cache import cache
from django.http import HttpResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@ensure_csrf_cookie
@api_view(["GET"])
@permission_classes([AllowAny])
def me(request):
    """
    Kto jest zalogowany — i przy okazji jedyne miejsce ustawiające cookie
    `csrftoken`. Front woła to na starcie, więc ma token, zanim cokolwiek zapisze.
    """
    user = request.user
    return Response(
        {
            "authenticated": user.is_authenticated,
            "name": (user.get_full_name() or user.get_username()) if user.is_authenticated else None,
        }
    )


# ponytail: licznik w domyślnym LocMemCache jest per proces — przy kilku workerach
# limit mnoży się przez ich liczbę. Wspólny cache (Redis), gdy to zacznie mieć znaczenie.
LOGIN_LIMIT = 10
LOGIN_WINDOW = 15 * 60


class ThrottledLoginView(LoginView):
    """
    Logowanie hasłem z limitem nieudanych prób na adres IP.

    Konta zakładane w /admin mają hasła, a goły `LoginView` przyjmował dowolną
    liczbę POST-ów — zgadywanie hasła instruktora bez żadnego hamulca. Po
    przekroczeniu limitu blokowane jest też DOBRE hasło: inaczej zgadujący i tak
    by w końcu trafił. Udane logowanie zeruje licznik.
    """

    def _key(self):
        return f"login-failures:{self.request.META.get('REMOTE_ADDR', '')}"

    def post(self, request, *args, **kwargs):
        if cache.get(self._key(), 0) >= LOGIN_LIMIT:
            return HttpResponse("Za dużo nieudanych prób logowania. Spróbuj za kwadrans.", status=429)
        return super().post(request, *args, **kwargs)

    def form_invalid(self, form):
        key = self._key()
        cache.set(key, cache.get(key, 0) + 1, LOGIN_WINDOW)
        return super().form_invalid(form)

    def form_valid(self, form):
        cache.delete(self._key())
        return super().form_valid(form)
