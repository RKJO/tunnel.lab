"""
Wejście z aplikacji 3D.

Slug liczy serwer, więc front NIGDY nie wysyła `id` — wysyła `name`. Walidacja
kształtu siedzi tutaj (a nie tylko w modelu), bo `ValidationError` z modelu
wyleciałby z widoku jako 500, a klient ma dostać 400 z listą tego, co jest nie tak.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Clip, Formation, Pose, unique_slug
from .validate import validate_clip, validate_formation, validate_pose


class PoseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pose
        fields = ["slug", "name", "category", "published", "data", "updated"]
        read_only_fields = ["slug", "updated"]

    def validate(self, attrs):
        author = self.context["request"].user
        # `.get` z zapasem z instancji: PATCH (np. z przeglądarki DRF) przysyła
        # część pól, a KeyError wyleciałby stąd jako 500 zamiast 400.
        name = attrs.get("name", getattr(self.instance, "name", ""))
        category = attrs.get("category", getattr(self.instance, "category", ""))
        data = attrs.get("data", getattr(self.instance, "data", {}))
        slug = self.instance.slug if self.instance else unique_slug(Pose, name, author)
        data = {**data, "id": slug, "name": name, "category": category}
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


class ClipSerializer(serializers.ModelSerializer):
    # Model ma `blank=True` (panel admina zostawia to na potem — zobacz
    # models.py), ale API nie: pusta etykieta slugifikuje się do "", pod
    # fallbackiem "unnamed" ląduje każdy nienazwany klip tego samego autora —
    # server-owned slug ma gwarantować tożsamość, więc nie może jej dostawać
    # od klienta pustej.
    label = serializers.CharField(max_length=120)

    class Meta:
        model = Clip
        fields = ["slug", "label", "published", "data", "updated"]
        read_only_fields = ["slug", "updated"]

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


class FormationSerializer(serializers.ModelSerializer):
    label = serializers.CharField(max_length=120)

    class Meta:
        model = Formation
        fields = ["slug", "label", "published", "data", "updated"]
        read_only_fields = ["slug", "updated"]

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

        attrs["slug"] = slug
        attrs["label"] = label
        attrs["data"] = data
        return attrs

    def create(self, validated):
        # Patrz komentarz w PoseSerializer.create — ta sama poprawka, ten sam powód.
        author = validated.pop("author")
        obj, _ = Formation.objects.update_or_create(
            slug=validated.pop("slug"), author=author, defaults=validated
        )
        return obj
