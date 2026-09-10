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
