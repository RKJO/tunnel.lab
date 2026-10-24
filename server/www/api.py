"""
API strony `made4.pl` dla anonimowych odwiedzających.

Bez uwierzytelniania, więc i bez CSRF: strona nie ustawia żadnego ciasteczka (decyzja D14
w planie strony) i nie ma sesji, którą formularz mógłby nadużyć.
"""
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.core.cache import cache
from django.db.models import F
from rest_framework import serializers, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts.views import client_ip

from . import flyspot
from .home import PARAMS
from .models import LEVELS, OFFERS, Inquiry, Like

# Kilka zgłoszeń na godzinę z jednego adresu wystarcza człowiekowi, który się pomylił.
INQUIRY_LIMIT = 5
INQUIRY_WINDOW = 60 * 60
# Polubienia: człowiek kliknie kilka kart, więc 60 na godzinę z jednego adresu mu nie przeszkadza.
LIKE_LIMIT = 60
LIKE_WINDOW = 60 * 60
SOURCE_FIELDS = ("utm_source", "utm_medium", "utm_campaign", "utm_content", "referrer")
PHONE = re.compile(r"^[\d+()\-\s]+$")
# Okno wolnych terminów na stronie (D9). Liczy je serwer, nie klient: dowolne zakresy z adresu
# omijałyby cache i każdy był osobnym zapytaniem do cudzego API.
WINDOW_DAYS = 14
WARSAW = ZoneInfo("Europe/Warsaw")


class InquirySerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    phone = serializers.CharField(max_length=30)
    level = serializers.ChoiceField(choices=list(LEVELS), required=False, allow_blank=True)
    offer = serializers.ChoiceField(choices=list(OFFERS), required=False, allow_blank=True)
    slot_date = serializers.DateField(required=False, allow_null=True)
    slot_from = serializers.TimeField(required=False, allow_null=True, input_formats=["%H:%M"])
    preferred = serializers.CharField(max_length=120, required=False, allow_blank=True)
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    # Pułapka na boty: pole ukryte na stronie, człowiek go nie wypełni.
    website = serializers.CharField(required=False, allow_blank=True)
    utm_source = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_medium = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_campaign = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_content = serializers.CharField(max_length=200, required=False, allow_blank=True)
    referrer = serializers.CharField(max_length=200, required=False, allow_blank=True)

    def validate_phone(self, value):
        if not PHONE.match(value) or sum(c.isdigit() for c in value) < 9:
            raise serializers.ValidationError("Podaj numer telefonu.")
        return value


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def inquiries(request):
    key = f"inquiries:{client_ip(request)}"
    sent = cache.get(key, 0)
    if sent >= INQUIRY_LIMIT:
        return Response(
            {"detail": "Za dużo zgłoszeń. Spróbuj za godzinę albo napisz na WhatsAppie."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    serializer = InquirySerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    cache.set(key, sent + 1, INQUIRY_WINDOW)

    data = serializer.validated_data
    if data.pop("website", ""):
        # Bot dostaje to samo co człowiek, żeby nie uczył się omijać pułapki.
        return Response({"ok": True}, status=status.HTTP_201_CREATED)
    source = {field: value for field in SOURCE_FIELDS if (value := data.pop(field, ""))}
    # Przy okazji zapisu; poza tym `manage.py purge_inquiries` przy każdym wdrożeniu (i z crona).
    Inquiry.purge()
    Inquiry.objects.create(**data, source=source)
    return Response({"ok": True}, status=status.HTTP_201_CREATED)


class LikeSerializer(serializers.Serializer):
    target = serializers.CharField(max_length=140)
    liked = serializers.BooleanField()

    def validate_target(self, value):
        # Tylko opublikowane rekordy czterech typów karuzeli: `pose:<slug>`, `track:…`, `figure:…`,
        # `sequence:…`.
        param, _, slug = value.partition(":")
        model = next((model for model, name in PARAMS if name == param), None)
        if not model or not model.objects.filter(slug=slug, published=True).exists():
            raise serializers.ValidationError("Nie ma takiej karty.")
        return value


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def likes(request):
    key = f"likes:{client_ip(request)}"
    done = cache.get(key, 0)
    if done >= LIKE_LIMIT:
        return Response(
            {"detail": "Za dużo polubień. Spróbuj za godzinę."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    # Liczy każdą próbę, także z błędnym celem: inaczej zgadywanie slugów omija limit.
    cache.set(key, done + 1, LIKE_WINDOW)
    serializer = LikeSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    target, liked = serializer.validated_data["target"], serializer.validated_data["liked"]
    Like.objects.get_or_create(target=target)
    # F() liczy w bazie, więc równoległe kliknięcia się nie gubią; cofnięcie nigdy poniżej zera.
    # ponytail: bez kont serwer nie wie, czy cofający lubił, a przed nabijaniem chroni tylko limit
    # na adres; gdy to za mało, klucz urządzenia albo captcha.
    if liked:
        Like.objects.filter(target=target).update(count=F("count") + 1)
    else:
        Like.objects.filter(target=target, count__gt=0).update(count=F("count") - 1)
    return Response({"count": Like.objects.get(target=target).count})


def _today():
    return datetime.now(WARSAW).date()


def _unavailable():
    return Response({"detail": "FlySpot niedostępny"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def availability_days(request):
    start = _today()
    try:
        return Response(flyspot.days(start, start + timedelta(days=WINDOW_DAYS - 1)))
    except flyspot.FlySpotError:
        return _unavailable()


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def availability_slots(request):
    try:
        day = date.fromisoformat(request.GET.get("date", ""))
    except ValueError:
        day = None
    start = _today()
    if not day or not start <= day < start + timedelta(days=WINDOW_DAYS):
        return Response(
            {"detail": f"Podaj date (RRRR-MM-DD) z najbliższych {WINDOW_DAYS} dni."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        return Response(flyspot.slots(day))
    except flyspot.FlySpotError:
        return _unavailable()
