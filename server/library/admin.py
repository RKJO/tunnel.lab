from django import forms
from django.contrib import admin
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.admin.utils import construct_change_message, unquote
from django.core.exceptions import PermissionDenied
from django.http import Http404
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.html import format_html
from django.utils.safestring import mark_safe
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _

from .models import Clip, Discipline, Formation, PlayerSettings, Pool, Pose, PoseKind, Sequence
from .views import _uses_pose

LOCK = mark_safe(
    '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">'
    '<rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor"/>'
    '<path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor"/></svg>'
)


@admin.register(Discipline)
class DisciplineAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "order")


@admin.register(Pool)
class PoolAdmin(admin.ModelAdmin):
    # `counts` i `groups` to JSON — walidację robi Pool.clean() (schema/pool.schema.json).
    list_display = ("name", "slug", "counts", "order")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(PoseKind)
class PoseKindAdmin(admin.ModelAdmin):
    list_display = ("slug", "name", "orientation", "order")
    prepopulated_fields = {"slug": ("name",)}


# Kolumny-kopie (orientation, group, code, count) mają editable=False: liczy je
# clean() z `data`, więc w adminie są tylko do odczytu. `category` też: od Taska 12 to lustro
# orientacji — Pozycję przestawia się kategorią (`kind`).
class PoseCardForm(forms.ModelForm):
    """Szybka edycja w karcie obok listy; pełny formularz (JSON) — pod „Edytuj wszystko”."""

    class Meta:
        model = Pose
        fields = ("kind", "locked", "published", "on_home", "home_order")


class SlugFixedAdmin(admin.ModelAdmin):
    """
    Slug zapisanego rekordu tylko do odczytu: wskazują go Tory, Figury, Sekwencje, linki, polubienia
    i okładki — edycja po cichu zrywałaby te odniesienia. Przy dodawaniu slug trzeba wpisać.
    """

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        return (*fields, "slug") if obj else fields


@admin.register(Pose)
class PoseAdmin(SlugFixedAdmin):
    # Bez daty zmiany: obok karty (320 px) lista ma być czytelna, a datę widać w historii rekordu.
    list_display = ("pose", "kind_label", "author", "published", "deletion")
    list_select_related = ("author", "kind")
    list_filter = ("kind", "locked", "published", "author")
    readonly_fields = ("orientation", "category")
    search_fields = ("slug", "name")
    actions = ("lock", "unlock")

    @admin.display(description=_("pose"), ordering="name")
    def pose(self, obj):
        return format_html('{}<span class="slug">{}</span>', obj.name, obj.slug)

    # Jedna kolumna zamiast trzech (kind, category, orientation): kategoria z panelu, a bez niej
    # orientacja w tym samym zapisie co nazwy kategorii (head-down → Head down).
    @admin.display(description=_("kind"), ordering="orientation")
    def kind_label(self, obj):
        return obj.kind.name if obj.kind else obj.orientation.replace("-", " ").capitalize()

    @admin.display(description=_("deletion"), ordering="locked")
    def deletion(self, obj):
        if obj.locked:
            return format_html('<span class="lock">{}{}</span>', LOCK, gettext("locked"))
        return gettext("allowed")

    @admin.action(description=_("Lock against deletion"), permissions=["change"])
    def lock(self, request, queryset):
        count = self._lock(request, queryset, True)
        self.message_user(request, gettext("Locked: %(n)d") % {"n": count})

    @admin.action(description=_("Unlock"), permissions=["change"])
    def unlock(self, request, queryset):
        count = self._lock(request, queryset, False)
        self.message_user(request, gettext("Unlocked: %(n)d") % {"n": count})

    def _lock(self, request, queryset, locked):
        """Zmienia tylko te, które tego wymagają, i każdą zapisuje w historii rekordu."""
        # Lista przed update: filtr listy („zablokowana: nie”) po zmianie by je zgubił.
        poses = list(queryset.exclude(locked=locked))
        Pose.objects.filter(pk__in=[p.pk for p in poses]).update(locked=locked)
        # Etykieta po angielsku, jak z construct_change_message; historia tłumaczy ją przy odczycie.
        LogEntry.objects.log_actions(
            request.user.pk, poses, CHANGE, [{"changed": {"fields": ["Locked against deletion"]}}]
        )
        return len(poses)

    def get_urls(self):
        # Przed `super()`: jego `<path:object_id>/` łapie wszystko pod rekordem.
        card = path(
            "<path:object_id>/card/",
            self.admin_site.admin_view(self.card_view),
            name="library_pose_card",
        )
        return [card, *super().get_urls()]

    def card_view(self, request, object_id):
        pose = self.get_object(request, unquote(object_id))
        if pose is None:
            raise Http404
        if not self.has_view_permission(request, pose):
            raise PermissionDenied
        can_change = self.has_change_permission(request, pose)
        form, saved = PoseCardForm(instance=pose), False
        if request.method == "POST":
            if not can_change:
                raise PermissionDenied
            form = PoseCardForm(request.POST, instance=pose)
            if form.is_valid():
                form.save()
                self.log_change(request, pose, construct_change_message(form, None, False))
                saved = True
        # ponytail: przegląd torów w Pythonie, jak w PoseViewSet.destroy.
        tracks = sum(_uses_pose(c.data, pose.slug) for c in Clip.objects.only("data"))
        return TemplateResponse(request, "admin/library/pose/card.html", {
            "pose": pose,
            "form": form,
            "saved": saved,
            "tracks": tracks,
            "can_change": can_change,
            "change_url": reverse("admin:library_pose_change", args=[pose.pk]),
        })


@admin.register(Clip)
class ClipAdmin(SlugFixedAdmin):
    list_display = (
        "id", "slug", "label", "author", "approved", "needs_fix", "published", "on_home",
        "home_order", "updated",
    )
    list_display_links = ("slug",)
    list_editable = ("published", "on_home", "home_order")
    list_select_related = ("author",)
    list_filter = ("published", "author")
    search_fields = ("slug", "label")


@admin.register(Formation)
class FormationAdmin(SlugFixedAdmin):
    list_display = (
        "slug", "label", "code", "group", "count", "author", "published", "on_home", "home_order",
        "updated",
    )
    list_editable = ("published", "on_home", "home_order")
    list_select_related = ("author",)
    list_filter = ("group", "count", "disciplines", "published", "author")
    readonly_fields = ("group", "code", "count")
    search_fields = ("slug", "label", "code")


@admin.register(Sequence)
class SequenceAdmin(SlugFixedAdmin):
    list_display = (
        "slug", "label", "count", "author", "published", "on_home", "home_order", "updated",
    )
    list_editable = ("published", "on_home", "home_order")
    list_select_related = ("author",)
    list_filter = ("count", "disciplines", "published", "author")
    readonly_fields = ("count",)
    search_fields = ("slug", "label")


@admin.register(PlayerSettings)
class PlayerSettingsAdmin(admin.ModelAdmin):
    """Jeden wiersz: lista od razu otwiera formularz, bez dodawania i usuwania."""

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        if not self.has_view_or_change_permission(request):
            raise PermissionDenied
        return redirect("admin:library_playersettings_change", PlayerSettings.load().pk)
