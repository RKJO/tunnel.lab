"""„Szkice i uwagi” z ekranu po zalogowaniu: uwagi do pobrania dla Claude i paczka z telefonu."""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import render

from library.models import Note


@login_required(login_url="login")
def upload_drafts(request):
    if not request.user.is_superuser:
        raise PermissionDenied
    lab = (settings.STUDIO_URL or settings.APP_BASE).rstrip("/") + "/"
    opened = Note.objects.filter(done=None).count()
    return render(request, "accounts/szkice.html", {"lab": lab, "notes": opened})
