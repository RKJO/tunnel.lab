"""
API strony `made4.pl` dla anonimowych odwiedzających.

Bez uwierzytelniania, więc i bez CSRF: strona nie ustawia żadnego ciasteczka (decyzja D14
w planie strony) i nie ma sesji, którą formularz mógłby nadużyć.
"""
import re
from datetime import date, timedelta

from django.core.cache import cache
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts.views import client_ip

from . import flyspot
from .models import LEVELS, OFFERS, Inquiry

# Kilka zgłoszeń na godzinę z jednego adresu wystarcza człowiekowi, który się pomylił.
INQUIRY_LIMIT = 5
INQUIRY_WINDOW = 60 * 60
# Polityka prywatności obiecuje najwyżej 12 miesięcy (D13).
INQUIRY_RETENTION = timedelta(days=365)
SOURCE_FIELDS = ("utm_source", "utm_medium", "utm_campaign", "utm_content", "referrer")
PHONE = re.compile(r"^[\d+()\-\s]+$")
# Zakres dni w jednym zapytaniu o kalendarz (docs/kiedy-lecimy-flyspot.md, §4).
MAX_DAYS = 31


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
    Inquiry.objects.filter(created__lt=timezone.now() - INQUIRY_RETENTION).delete()
    Inquiry.objects.create(**data, source=source)
    return Response({"ok": True}, status=status.HTTP_201_CREATED)


def _date(value):
    try:
        return date.fromisoformat(value or "")
    except ValueError:
        return None


def _unavailable():
    return Response({"detail": "FlySpot niedostępny"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def availability_days(request):
    start, end = _date(request.GET.get("from")), _date(request.GET.get("to"))
    if not start or not end or not timedelta(0) <= end - start < timedelta(days=MAX_DAYS):
        return Response(
            {"detail": f"Podaj from i to (RRRR-MM-DD), najwyżej {MAX_DAYS} dni."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        return Response(flyspot.days(start, end))
    except flyspot.FlySpotError:
        return _unavailable()


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def availability_slots(request):
    day = _date(request.GET.get("date"))
    if not day:
        return Response({"detail": "Podaj date (RRRR-MM-DD)."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        return Response(flyspot.slots(day))
    except flyspot.FlySpotError:
        return _unavailable()
