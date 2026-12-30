"""
Wejście z aplikacji 3D.

Slug liczy serwer, więc front NIGDY nie wysyła `id` — wysyła `name`. Walidacja
kształtu siedzi tutaj (a nie tylko w modelu), bo `ValidationError` z modelu
wyleciałby z widoku jako 500, a klient ma dostać 400 z listą tego, co jest nie tak.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers, status
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import APIException

from .drafts import DRAFTS_USER
from .models import (
    Clip,
    Discipline,
    Formation,
    Pool,
    Pose,
    PoseKind,
    Sequence,
    legacy_category,
    pose_orientation,
    sequences_using,
    unique_slug,
)
from .validate import validate_clip, validate_formation, validate_pose, validate_sequence


class Conflict(APIException):
    """409 z listą tego, co blokuje zmianę — jak przy usuwaniu używanej Pozycji."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Conflict."


def _mine(self, obj):
    request = self.context.get("request")
    return bool(request and obj.author_id == request.user.pk)


# Krótki numer rekordu: z literą poziomu to ID w aplikacji (T12), którym mówi się o szkicu.
def _number():
    return serializers.IntegerField(source="pk", read_only=True)


# `approved` i `needs_fix` ustawia tylko `POST …/review/`, więc w każdym rekordzie są do odczytu.
def _cover(self, obj):
    return obj.cover.url if obj.cover else None


def _draft(self, obj):
    """Rekord konta szkiców (z filmu albo z planu); opublikowany jest już zwykłym rekordem."""
    return obj.author.username == DRAFTS_USER and not obj.published


def _disciplines():
    return serializers.SlugRelatedField(
        many=True, slug_field="slug", queryset=Discipline.objects.all(), required=False
    )


class DisciplineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Discipline
        fields = ["slug", "name", "order"]


class PoseKindSerializer(serializers.ModelSerializer):
    class Meta:
        model = PoseKind
        fields = ["slug", "name", "orientation", "order"]


class PoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pool
        fields = ["slug", "name", "order", "counts", "groups"]


class TokenSavesDrafts:
    """
    Klucz narzędzia zapisuje tylko szkice (spec): publikacja to ręczna decyzja w studiu, a
    publikacja Figury/Sekwencji wciąga w górę cudze rekordy. Jedno miejsce dla czterech rekordów;
    sesja bez zmian. Nowy rekord dostaje `published=False`, zmiana na `published=True` to 400.
    """

    def to_internal_value(self, data):
        attrs = super().to_internal_value(data)
        if isinstance(getattr(self.context.get("request"), "auth", None), Token):
            if self.instance is None:
                attrs["published"] = False
            elif attrs.get("published"):
                raise serializers.ValidationError(
                    {"detail": "Klucz narzędzia zapisuje tylko szkice; publikuje się w studiu."}
                )
        return attrs


class PoseSerializer(TokenSavesDrafts, serializers.ModelSerializer):
    number = _number()
    mine = serializers.SerializerMethodField()
    get_mine = _mine
    cover = serializers.SerializerMethodField()
    get_cover = _cover
    draft = serializers.SerializerMethodField()
    get_draft = _draft
    kind = serializers.SlugRelatedField(
        slug_field="slug", queryset=PoseKind.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Pose
        fields = [
            "slug", "name", "category", "kind", "published", "data", "updated", "mine", "locked",
            "order", "cover", "number", "approved", "needs_fix", "draft",
        ]
        # `locked` zmienia tylko admin — z aplikacji nie da się zdjąć blokady. `order` ustawia tylko
        # `POST /api/poses/reorder/`: zwykły zapis Pozycji nie ma jej przestawiać.
        read_only_fields = [
            "slug", "updated", "mine", "locked", "order", "approved", "needs_fix",
        ]
        # Task 12: orientację niesie `data.orientation` albo `kind`; `category` liczy serwer.
        extra_kwargs = {"category": {"required": False}}

    def validate(self, attrs):
        author = self.context["request"].user
        # `.get` z zapasem z instancji: PATCH (np. z przeglądarki DRF) przysyła
        # część pól, a KeyError wyleciałby stąd jako 500 zamiast 400.
        name = attrs.get("name", getattr(self.instance, "name", ""))
        category = attrs.get("category", getattr(self.instance, "category", ""))
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        if not isinstance(data, dict):
            raise serializers.ValidationError({"data": ["Oczekiwano obiektu."]})
        # Walidujemy to, co zapisze `Pose.clean()` (KT5, Task 12), nie to, co przysłał klient.
        orientation = pose_orientation(kind, data, category)
        category = legacy_category(orientation)
        slug = self.instance.slug if self.instance else unique_slug(Pose, name, author)
        data = {**data, "id": slug, "name": name, "category": category, "orientation": orientation}
        try:
            validate_pose(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc
        attrs["slug"] = slug
        attrs["name"] = name
        attrs["category"] = category
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # POST jest upsertem: front ma jedną funkcję zapisu i nie odróżnia
        # "nowa pozycja" od "ta sama nazwa co wczoraj". `unique_slug` gwarantuje,
        # że trafiamy wyłącznie we własny rekord — ALE to gwarancja w chwili
        # sprawdzenia, nie w chwili zapisu. `author` musi więc siedzieć w
        # WARUNKU wyszukania, nie tylko w `defaults`: inaczej wyścig (dwóch
        # instruktorów bierze ten sam wolny slug niemal jednocześnie) trafia w
        # CUDZY rekord i po cichu przepisuje go na siebie. Z `author` w
        # lookupie taki wyścig rzuca IntegrityError (głośny 500) zamiast
        # kraść cudzą pozycję — to jest właściwy kompromis.
        author = validated.pop("author")
        obj, _ = Pose.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        return obj


class PublishRules:
    """
    Zasada publikacji Toru (opublikowane Pozycje, właściciel 25.10) siedzi w modelu, bo admin
    i shell zapisują z pominięciem DRF. Tu tylko odpowiedź 400 z polem zamiast 500.
    """

    def save(self, **kwargs):
        try:
            return super().save(**kwargs)
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "error_dict") else {"data": exc.messages}
            raise serializers.ValidationError(detail) from exc


class ClipSerializer(TokenSavesDrafts, PublishRules, serializers.ModelSerializer):
    number = _number()
    mine = serializers.SerializerMethodField()
    get_mine = _mine
    cover = serializers.SerializerMethodField()
    get_cover = _cover
    draft = serializers.SerializerMethodField()
    get_draft = _draft
    # Model ma `blank=True` (panel admina zostawia to na potem — zobacz
    # models.py), ale API nie: pusta etykieta slugifikuje się do "", pod
    # fallbackiem "unnamed" ląduje każdy nienazwany klip tego samego autora —
    # server-owned slug ma gwarantować tożsamość, więc nie może jej dostawać
    # od klienta pustej.
    label = serializers.CharField(max_length=120)

    class Meta:
        model = Clip
        fields = [
            "slug", "label", "published", "data", "updated", "mine", "cover",
            "number", "approved", "needs_fix", "draft",
        ]
        read_only_fields = ["slug", "updated", "mine", "approved", "needs_fix"]

    def validate(self, attrs):
        author = self.context["request"].user
        label = attrs.get("label", getattr(self.instance, "label", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = (
            self.instance.slug
            if self.instance
            else unique_slug(Clip, label, author, name_field="label")
        )
        data = {**data, "id": slug, "label": label}
        try:
            validate_clip(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc

        # `poseId` to klucz obcy i serwer go egzekwuje. localStorage nigdy tego
        # nie sprawdzał, więc tor z martwym odniesieniem wywalał się dopiero
        # u tego, kto go wczytał.
        # ponytail: sprawdzenie tylko w DRF. Clip zrobiony w /admin albo w shellu
        # nadal może wskazać nieistniejącą pozycję — model-level check kosztowałby
        # zapytanie w clean() przy każdym zapisie. Dołożyć, gdy ktoś na to wpadnie.
        wanted = {k["poseId"] for k in data.get("waypoints", []) if k.get("poseId")}
        known = set(Pose.objects.filter(slug__in=wanted).values_list("slug", flat=True))
        if wanted - known:
            raise serializers.ValidationError(
                {"data": [f"unknown pose: {s}" for s in sorted(wanted - known)]}
            )

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # Patrz komentarz w PoseSerializer.create — ta sama poprawka, ten sam powód.
        author = validated.pop("author")
        obj, _ = Clip.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        return obj


class FormationSerializer(TokenSavesDrafts, PublishRules, serializers.ModelSerializer):
    number = _number()
    label = serializers.CharField(max_length=120)
    mine = serializers.SerializerMethodField()
    get_mine = _mine
    cover = serializers.SerializerMethodField()
    get_cover = _cover
    draft = serializers.SerializerMethodField()
    get_draft = _draft
    disciplines = _disciplines()

    class Meta:
        model = Formation
        fields = [
            "slug", "label", "published", "data", "updated", "disciplines", "mine", "cover",
            "number", "approved", "needs_fix", "draft",
        ]
        read_only_fields = ["slug", "updated", "mine", "approved", "needs_fix"]

    def validate(self, attrs):
        author = self.context["request"].user
        label = attrs.get("label", getattr(self.instance, "label", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = (
            self.instance.slug
            if self.instance
            else unique_slug(Formation, label, author, name_field="label")
        )
        data = {**data, "id": slug, "label": label}
        try:
            validate_formation(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc

        # `clipId` to klucz obcy i serwer go egzekwuje — ten sam powód, co
        # sprawdzenie `poseId` w `ClipSerializer`.
        wanted = {slot["clipId"] for slot in data.get("flyers", [])}
        known = set(Clip.objects.filter(slug__in=wanted).values_list("slug", flat=True))
        if wanted - known:
            raise serializers.ValidationError(
                {"data": [f"unknown clip: {s}" for s in sorted(wanted - known)]}
            )

        # Nadpisanie Figury inną liczbą flyerów po cichu psułoby każdą Sekwencję,
        # która jej używa (także cudzą) — ten sam strażnik co przy usuwaniu.
        prev = Formation.objects.filter(slug=slug, author=author).first()
        if prev and prev.data.get("count") != data.get("count"):
            using = sequences_using(slug)
            if using:
                raise Conflict({"detail": "Figure is used by sequences.", "sequences": using})

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # Patrz komentarz w PoseSerializer.create — ta sama poprawka, ten sam powód.
        author = validated.pop("author")
        disciplines = validated.pop("disciplines", None)
        obj, _ = Formation.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        if disciplines is not None:
            obj.disciplines.set(disciplines)
        return obj


def _rising(waypoints):
    return all(b["t"] > a["t"] for a, b in zip(waypoints, waypoints[1:], strict=False))


class SequenceSerializer(TokenSavesDrafts, PublishRules, serializers.ModelSerializer):
    number = _number()
    label = serializers.CharField(max_length=120)
    mine = serializers.SerializerMethodField()
    get_mine = _mine
    cover = serializers.SerializerMethodField()
    get_cover = _cover
    draft = serializers.SerializerMethodField()
    get_draft = _draft
    disciplines = _disciplines()

    class Meta:
        model = Sequence
        fields = [
            "slug", "label", "published", "data", "updated", "disciplines", "mine", "cover",
            "number", "approved", "needs_fix", "draft",
        ]
        read_only_fields = ["slug", "updated", "mine", "approved", "needs_fix"]

    def validate(self, attrs):
        author = self.context["request"].user
        label = attrs.get("label", getattr(self.instance, "label", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = (
            self.instance.slug
            if self.instance
            else unique_slug(Sequence, label, author, name_field="label")
        )
        data = {**data, "id": slug, "label": label}
        try:
            validate_sequence(data)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"data": exc.messages}) from exc

        # Jedyne twarde błędy Sekwencji (spec): Figura istnieje i ma ten sam `count`,
        # lokalne wersje to poprawne Tory. Luki i orientacja to ostrzeżenia playera.
        # `count` z `data`, nie z kolumny-kopii: po oknie rollbacku kolumna bywa stara.
        wanted = {step["figure"] for step in data["steps"]}
        counts = dict(Formation.objects.filter(slug__in=wanted).values_list("slug", "data__count"))
        errors = [f"unknown figure: {s}" for s in sorted(wanted - counts.keys())]
        errors += [
            f"figure {s} has {n} flyers, sequence has {data['count']}"
            for s, n in sorted(counts.items())
            if n != data["count"]
        ]

        poses = set()
        for k, step in enumerate(data["steps"]):
            for idx, clip in step.get("local", {}).items():
                if int(idx) >= data["count"]:
                    errors.append(f"step {k} local {idx}: no such flyer")
                    continue
                try:
                    validate_clip({**clip, "id": f"krok-{k}@{idx}"})
                except DjangoValidationError as exc:
                    errors += [f"step {k} local {idx}: {m}" for m in exc.messages]
                    continue
                waypoints = clip.get("waypoints", [])
                if not _rising(waypoints):
                    errors.append(f"step {k} local {idx}: waypoint times must rise")
                poses |= {w["poseId"] for w in waypoints if w.get("poseId")}
        known = set(Pose.objects.filter(slug__in=poses).values_list("slug", flat=True))
        errors += [f"unknown pose: {s}" for s in sorted(poses - known)]
        if errors:
            raise serializers.ValidationError({"data": errors})

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # Patrz komentarz w PoseSerializer.create — ta sama poprawka, ten sam powód.
        author = validated.pop("author")
        disciplines = validated.pop("disciplines", None)
        obj, _ = Sequence.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        if disciplines is not None:
            obj.disciplines.set(disciplines)
        return obj
