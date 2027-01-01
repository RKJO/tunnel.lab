from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import SAFE_METHODS, AllowAny, BasePermission
from rest_framework.response import Response

from www import reels

from .drafts import DRAFTS_USER, add_draft, own_copy
from .models import (
    Clip,
    Discipline,
    Formation,
    PlayerSettings,
    Pool,
    Pose,
    PoseKind,
    Sequence,
    sequences_using,
    unique_slug,
)
from .packs import BadPack, load_pack
from .serializers import (
    ClipSerializer,
    DisciplineSerializer,
    FormationSerializer,
    PoolSerializer,
    PoseKindSerializer,
    PoseSerializer,
    SequenceSerializer,
)

COVER_MAX_BYTES = 2 * 1024 * 1024
PACK_MAX_BYTES = 8 * 1024 * 1024


def image_kind(file):
    """Rozszerzenie dla WebP, JPEG i PNG po magicznych bajtach; reszta (i brak pliku) → None."""
    if file is None or file.size > COVER_MAX_BYTES:
        return None
    head = file.read(12)
    file.seek(0)
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    if head[:3] == b"\xff\xd8\xff":
        return "jpg"
    if head[:4] == b"\x89PNG":
        return "png"
    return None


class IsAuthorOrReadOnly(BasePermission):
    """Czytać może każdy, zmieniać tylko autor rekordu albo superuser."""

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return obj.author_id == request.user.pk or request.user.is_superuser


class CopyMixin:
    """
    „Kopiuj do siebie" (spec, ustalenie 8): katalog wspólny, edycja przez kopię.
    Kopia jest prywatna (`published=False`) i niesie te same odniesienia — Tory
    i Pozycje zostają cudze, dopóki użytkownik ich też nie skopiuje albo nie
    zapisze pod własną nazwą (unique_slug robi wtedy własny rekord sam).
    """

    name_field = "label"
    copy_fields = ("label",)

    @action(detail=True, methods=["post"])
    def copy(self, request, slug=None):
        # Bez get_object(): uprawnienie obiektowe wpuszcza tylko autora, a kopiuje obcy.
        original = get_object_or_404(self.get_queryset(), slug=slug)
        me = request.user
        if original.author_id == me.pk:
            return Response({"detail": "To już twój rekord."}, status=status.HTTP_400_BAD_REQUEST)
        model = type(original)
        name = getattr(original, self.name_field)
        own = model.objects.filter(author=me, **{self.name_field: name}).first()
        if own:
            # Druga kopia nadpisałaby pracę na pierwszej — głośno zamiast po cichu.
            return Response(
                {"detail": "Masz już rekord o tej nazwie.", "slug": own.slug},
                status=status.HTTP_409_CONFLICT,
            )
        copy = model(
            slug=unique_slug(model, name, me, name_field=self.name_field),
            author=me,
            published=False,
            data={**original.data},
            **{field: getattr(original, field) for field in self.copy_fields},
        )
        copy.save()
        if hasattr(original, "disciplines"):
            copy.disciplines.set(original.disciplines.all())
        return Response(self.get_serializer(copy).data, status=status.HTTP_201_CREATED)


class LibraryViewSet(CopyMixin, viewsets.ModelViewSet):
    """Wspólny kształt czterech rekordów biblioteki: lista, zapis jako autor, kopia."""

    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"
    model = None
    prefetch = ()

    def get_queryset(self):
        qs = self.model.objects.prefetch_related(*self.prefetch)
        # Instruktorzy pracują na wspólnej bibliotece i widzą się nawzajem.
        # Anonim (przyszła strona publiczna) widzi wyłącznie to, co wypuszczone.
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def perform_destroy(self, instance):
        # Plik okładki nie znika sam z rekordem — bez tego media rosłyby o osierocone kadry.
        instance.cover.delete(save=False)
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser])
    def cover(self, request, slug=None):
        """
        Okładka rekordu (plan strony, Task 4): kadr ze studia albo dowolne zdjęcie. Rodzaj pliku
        po pierwszych bajtach, nie po nazwie ani nagłówku — te podaje klient.
        """
        record = self.get_object()
        image = request.FILES.get("image")
        kind = image_kind(image)
        if kind is None:
            return Response(
                {"detail": "Okładka: WebP, JPEG albo PNG do 2 MB."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        old = record.cover.name
        record.cover.save(f"{record.slug}.{kind}", image, save=False)
        record.save(update_fields=["cover"])
        if old:
            record.cover.storage.delete(old)
        return Response(self.get_serializer(record).data)

    @action(detail=True, methods=["post"])
    def review(self, request, slug=None):
        """
        Przegląd: `state` to `approved`, `fix` albo `todo` (cofa oba). Autor albo superuser, jak
        każda zmiana. Odpowiedź niesie rekord, na którym się dalej pracuje:
        zatwierdzony szkic oddaje swoją kopię (`own_copy`).
        """
        record = self.get_object()
        if isinstance(request.auth, Token):
            # Narzędzie zapisuje szkice; ocenia je człowiek w aplikacji.
            raise PermissionDenied("Rekord ocenia się w aplikacji.")
        state = request.data.get("state")
        if state not in ("approved", "fix", "todo"):
            return Response(
                {"detail": "Stan to approved, fix albo todo."}, status=status.HTTP_400_BAD_REQUEST
            )
        with transaction.atomic():
            record.approved = timezone.now() if state == "approved" else None
            record.needs_fix = state == "fix"
            record.save(update_fields=["approved", "needs_fix"])
            if state == "approved":
                # Dobry znaczy, że nie ma już czego poprawiać.
                record.notes.filter(done=None).update(done=timezone.now())
                own = own_copy(record, request.user)
                if own.pk != record.pk:
                    own.approved, own.needs_fix = record.approved, False
                    own.save(update_fields=["approved", "needs_fix"])
                    reels.move(record, own)
                    # Rysunki zatwierdzającego idą za lotem, na którym dalej pracuje.
                    record.drawings.filter(author=request.user).update(object_id=own.pk)
                    record = own
        return Response(self.get_serializer(record).data)

    def blocked(self, detail, **using):
        return Response({"detail": detail, **using}, status=status.HTTP_409_CONFLICT)


def _uses_pose(clip_data, slug):
    return any(w.get("poseId") == slug for w in clip_data.get("waypoints", []))


class PoseViewSet(LibraryViewSet):
    serializer_class = PoseSerializer
    model = Pose
    name_field = "name"
    copy_fields = ("name", "category", "kind")
    prefetch = ("kind", "author")

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        """
        Ręczna kolejność Pozycji w kategorii (właściciel 2026-10-13): `slugs` w żądanej kolejności
        dostają `order` 1, 2, 3… Wszystko albo nic — Pozycja, której nie wolno ruszać (cudza, a ty
        nie jesteś superuserem), cofa całość, żeby lista nie była ułożona do połowy.
        """
        slugs = request.data.get("slugs")
        if (
            not isinstance(slugs, list)
            or not slugs
            or not all(isinstance(s, str) for s in slugs)
            or len(set(slugs)) != len(slugs)
        ):
            return Response(
                {"detail": "Oczekiwano listy slugów."}, status=status.HTTP_400_BAD_REQUEST
            )
        poses = {p.slug: p for p in self.get_queryset().filter(slug__in=slugs)}
        if len(poses) != len(slugs):
            return Response({"detail": "Nieznana Pozycja."}, status=status.HTTP_400_BAD_REQUEST)
        for pose in poses.values():
            self.check_object_permissions(request, pose)
        with transaction.atomic():
            for index, slug in enumerate(slugs, start=1):
                Pose.objects.filter(pk=poses[slug].pk).update(order=index)
        return Response(
            [{"slug": slug, "order": index} for index, slug in enumerate(slugs, start=1)]
        )

    def destroy(self, request, *args, **kwargs):
        pose = self.get_object()
        if pose.locked:
            return self.blocked("Pose is locked.", locked=True)
        # ponytail: przegląd w Pythonie, O(n) po torach i krokach Sekwencji.
        # Indeks po JSON dopiero, gdy będą ich setki.
        clips = [clip.slug for clip in Clip.objects.all() if _uses_pose(clip.data, pose.slug)]
        # Lokalne wersje kroków (spec, ustalenie 10) też trzymają poseId.
        sequences = [
            seq.slug
            for seq in Sequence.objects.all()
            if any(
                _uses_pose(local, pose.slug)
                for step in seq.data.get("steps", [])
                for local in step.get("local", {}).values()
            )
        ]
        if clips or sequences:
            # Klucz `clips` bez zmian — czyta go dzisiejszy front (useLibrary.removePose).
            return self.blocked("Pose is used by clips.", clips=clips, sequences=sequences)
        return super().destroy(request, *args, **kwargs)


class ClipViewSet(LibraryViewSet):
    serializer_class = ClipSerializer
    model = Clip
    prefetch = ("author",)

    @action(detail=False, methods=["post"])
    def drafts(self, request):
        """Szkic z filmu: ta sama walidacja co zapis Toru, ale na konto szkiców i bez nadpisania."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        clip, new = add_draft(serializer.validated_data["label"], serializer.validated_data["data"])
        code = status.HTTP_201_CREATED if new else status.HTTP_200_OK
        return Response(self.get_serializer(clip).data, status=code)

    def destroy(self, request, *args, **kwargs):
        clip = self.get_object()
        # Figura z martwym clipId wywraca wczytanie u każdego, kto jej używa —
        # strażnik jak przy Pozycji. ponytail: O(n) po Figurach.
        formations = [
            f.slug
            for f in Formation.objects.all()
            if any(slot.get("clipId") == clip.slug for slot in f.data.get("flyers", []))
        ]
        if formations:
            return self.blocked("Clip is used by formations.", formations=formations)
        return super().destroy(request, *args, **kwargs)


class FormationViewSet(LibraryViewSet):
    serializer_class = FormationSerializer
    model = Formation
    prefetch = ("disciplines", "author")

    def destroy(self, request, *args, **kwargs):
        figure = self.get_object()
        using = sequences_using(figure.slug)
        if using:
            return self.blocked("Figure is used by sequences.", sequences=using)
        return super().destroy(request, *args, **kwargs)


class SequenceViewSet(LibraryViewSet):
    serializer_class = SequenceSerializer
    model = Sequence
    prefetch = ("disciplines", "author")


class DisciplineViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Discipline.objects.all()
    serializer_class = DisciplineSerializer
    lookup_field = "slug"


class PoseKindViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = PoseKind.objects.all()
    serializer_class = PoseKindSerializer
    lookup_field = "slug"


class PoolViewSet(viewsets.ReadOnlyModelViewSet):
    """Pule (etap B): słownik jak dyscypliny — czyta każdy, zmienia admin."""

    queryset = Pool.objects.all()
    serializer_class = PoolSerializer
    lookup_field = "slug"


@api_view(["GET"])
@permission_classes([AllowAny])
def player_settings(request):
    """Ustawienia publicznego playera z admina; front nakłada je tylko u oglądającego."""
    # Tylko odczyt: publiczny GET nie zakłada wiersza (robi to pierwsze wejście w admina).
    settings = PlayerSettings.objects.first()
    return Response({"wind": settings.wind if settings else PlayerSettings().wind})


class LoadsDrafts(BasePermission):
    """Paczka podmienia szkice konta szkiców: admin z aplikacji albo to konto swoim kluczem."""

    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and (user.is_superuser or user.username == DRAFTS_USER)


@api_view(["POST"])
@permission_classes([LoadsDrafts])
def draft_pack(request):
    """Paczka szkiców (`packs.py`). `?check=1`: co by weszło, bez zapisu."""
    if int(request.META.get("CONTENT_LENGTH") or 0) > PACK_MAX_BYTES:
        return Response({"detail": "Paczka ma ponad 8 MB."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        items = load_pack(request.data, check=request.query_params.get("check") == "1")
    except BadPack as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"items": items})
