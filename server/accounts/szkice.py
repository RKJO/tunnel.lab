"""„Wgraj szkice” z ekranu po zalogowaniu: plik z paczką z telefonu → `POST /api/drafts/`."""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import render


@login_required(login_url="login")
def upload_drafts(request):
    if not request.user.is_superuser:
        raise PermissionDenied
    lab = (settings.STUDIO_URL or settings.APP_BASE).rstrip("/") + "/"
    return render(request, "accounts/szkice.html", {"lab": lab})
