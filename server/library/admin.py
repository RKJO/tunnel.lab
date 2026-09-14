from django.contrib import admin

from .models import Clip, Formation, Pose


@admin.register(Pose)
class PoseAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "category", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("category", "published", "author")
    search_fields = ("slug", "name")


@admin.register(Clip)
class ClipAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("published", "author")
    search_fields = ("slug", "label")


@admin.register(Formation)
class FormationAdmin(admin.ModelAdmin):
    list_display = ("slug", "label", "author", "published", "updated")
    list_select_related = ("author",)
    list_filter = ("published", "author")
    search_fields = ("slug", "label")
