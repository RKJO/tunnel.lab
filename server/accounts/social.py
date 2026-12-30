"""„Social media” z ekranu po zalogowaniu: rozpiska w trzech częściach, edycja w panelu."""
from django.contrib.auth.decorators import login_required, permission_required
from django.shortcuts import render

from www.models import SocialPost

GROUPS = (
    (SocialPost.Status.READY, "Zrobione, do wrzucenia"),
    (SocialPost.Status.PLANNED, "Zaplanowane"),
    (SocialPost.Status.PUBLISHED, "Opublikowane"),
)


@login_required(login_url="login")
@permission_required("www.view_socialpost", raise_exception=True)
def social(request):
    posts = list(SocialPost.objects.all())
    groups = [(status, title, [p for p in posts if p.status == status]) for status, title in GROUPS]
    return render(request, "accounts/social.html", {"groups": groups})
