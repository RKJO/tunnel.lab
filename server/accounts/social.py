"""„Rolki” z ekranu po zalogowaniu: rozpiska w trzech częściach, edycja w panelu, loty z Laba."""
from django.conf import settings
from django.contrib.auth.decorators import login_required, permission_required
from django.shortcuts import render

from www.models import SocialPost
from www.reels import ready, with_flights

GROUPS = (
    (SocialPost.Status.READY, "Zrobione, do wrzucenia"),
    (SocialPost.Status.PLANNED, "Zaplanowane"),
    (SocialPost.Status.PUBLISHED, "Opublikowane"),
)


@login_required(login_url="login")
@permission_required("www.view_socialpost", raise_exception=True)
def social(request):
    posts = []
    for post, post.pinned in with_flights(SocialPost.objects.all()):
        # Lotu szuka się tylko do rolki, której jeszcze nie ma.
        post.waits = post.kind == SocialPost.Kind.REEL and post.status == SocialPost.Status.PLANNED
        posts.append(post)
    groups = [(status, title, [p for p in posts if p.status == status]) for status, title in GROUPS]
    return render(request, "accounts/social.html", {
        "groups": groups,
        "lab": (settings.STUDIO_URL or settings.APP_BASE).rstrip("/") + "/",
        "missing": sum(p.waits and not ready(p.pinned) for p in posts),
    })
