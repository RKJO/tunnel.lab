"""
Loty z biblioteki przypięte do rolek z rozpiski (właściciel 30.12.2026).

Przypina się w Labie, przy otwartym rekordzie, a `/start/social/` pokazuje, której rolce brakuje
zatwierdzonego lotu.
"""
from django.contrib.contenttypes.models import ContentType
from django.shortcuts import get_object_or_404
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from library.notes import KIND_OF, KINDS, LETTERS, LINKS, name_of

from .models import ReelFlight, SocialPost

STATES = {"todo": "do przejrzenia", "fix": "do poprawy", "approved": "zatwierdzony",
          "public": "na stronie"}


def review_state(record):
    """Jak `reviewState` w `src/data/review.js`."""
    if record.needs_fix:
        return "fix"
    if record.published:
        return "public"
    return "approved" if record.approved else "todo"


def flight_json(flight):
    record = flight.target
    kind, state = KIND_OF[type(record)], review_state(record)
    return {
        "kind": kind, "slug": record.slug, "number": f"{LETTERS[kind]}{record.pk}",
        "name": name_of(record), "state": state, "state_name": STATES[state],
        "link": f"?{LINKS[kind]}={record.slug}",
    }


def with_flights(posts):
    """`[(wpis, loty)]`; lot bez rekordu się nie pokazuje."""
    posts = posts.prefetch_related("flights__target")
    return [(p, [flight_json(f) for f in p.flights.all() if f.target]) for p in posts]


def ready(flights):
    """Czy rolka ma z czego powstać: jest lot i każdy jest zatwierdzony albo już na stronie."""
    return bool(flights) and all(f["state"] in ("approved", "public") for f in flights)


def move(old, new):
    """Zatwierdzony szkic ma własną kopię, więc rolka przechodzi na nią (`library/views.py`)."""
    for flight in list(old.reels.all()):
        ReelFlight.objects.get_or_create(post=flight.post, **_target(new))
        flight.delete()


def _target(record):
    return {"content_type": ContentType.objects.get_for_model(record), "object_id": record.pk}


class PlansReels(BasePermission):
    def has_permission(self, request, view):
        if isinstance(request.auth, Token):
            raise PermissionDenied("Rolki układa się w aplikacji.")
        return request.user.has_perm("www.change_socialpost")


def _post_json(post, flights):
    return {"id": post.pk, "number": post.number, "title": post.title, "flights": flights}


@api_view(["GET"])
@permission_classes([PlansReels])
def reels(request):
    """Wpisy, które jeszcze nie są opublikowane: do nich dobiera się loty."""
    posts = SocialPost.objects.exclude(status=SocialPost.Status.PUBLISHED)
    return Response([_post_json(*row) for row in with_flights(posts)])


@api_view(["POST"])
@permission_classes([PlansReels])
def reel_flight(request, pk):
    """`{kind, slug, on}`: przypina lot do rolki albo odpina."""
    post = get_object_or_404(SocialPost, pk=pk)
    model = KINDS.get(request.data.get("kind"))
    if not model:
        raise ValidationError({"detail": "Nieznany rodzaj rekordu."})
    target = _target(get_object_or_404(model, slug=str(request.data.get("slug"))))
    if request.data.get("on") is False:
        post.flights.filter(**target).delete()
    else:
        ReelFlight.objects.get_or_create(post=post, **target)
    return Response(_post_json(*with_flights(SocialPost.objects.filter(pk=pk))[0]))
