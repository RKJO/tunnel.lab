"""
Wejście z aplikacji 3D.

Slug liczy serwer, więc front NIGDY nie wysyła `id` — wysyła `name`. Walidacja
kształtu siedzi tutaj (a nie tylko w modelu), bo `ValidationError` z modelu
wyleciałby z widoku jako 500, a klient ma dostać 400 z listą tego, co jest nie tak.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Pose, unique_slug
from .validate import validate_pose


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
        # że trafiamy wyłącznie we własny rekord.
        author = validated.pop("author")
        obj, _ = Pose.objects.update_or_create(
            slug=validated.pop("slug"), defaults={**validated, "author": author}
        )
        return obj
