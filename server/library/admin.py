from django.contrib import admin

from .models import Clip, Discipline, Formation, Pose, PoseKind, Sequence


@admin.register(Discipline)
class DisciplineAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "order")


@admin.register(PoseKind)
class PoseKindAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "orientation", "order")
    prepopulated_fields = {"slug": ("name",)}


# Kolumny-kopie (orientation, group, code, count) mają editable=False: liczy je
# clean() z `data`, więc w adminie są tylko do odczytu. `category` też: od Taska 12 to lustro
# orientacji — Pozycję przestawia się kategorią (`kind`).
@admin.register(Pose)
class PoseAdmin(admin.ModelAdmin):
    list_display = (
        "slug",
        "name",
        "kind",
        "category",
        "orientation",
        "author",
        "published",
        "locked",
        "updated",
    )
    # Blokada przed usunięciem odhaczana wprost na liście (ptaszek + „Zapisz” na dole).
    list_editable = ("locked",)
    list_select_related = ("author", "kind")
    list_filter = ("kind", "orientation", "published", "locked", "author")
    readonly_fields = ("orientation", "category")
    search_fields = ("slug", "name")


@admin.register(Clip)
class ClipAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("published", "author")
    search_fields = ("slug", "label")


@admin.register(Formation)
class FormationAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "code", "group", "count", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("group", "count", "disciplines", "published", "author")
    readonly_fields = ("group", "code", "count")
    search_fields = ("slug", "label", "code")


@admin.register(Sequence)
class SequenceAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "count", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("count", "disciplines", "published", "author")
    readonly_fields = ("count",)
    search_fields = ("slug", "label")
