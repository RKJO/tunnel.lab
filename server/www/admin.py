from datetime import timedelta

from django import forms
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.http import Http404
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from .models import Article, ArticleImage, Inquiry, Like, Voucher


class ArticleImageInline(admin.TabularInline):
    model = ArticleImage
    extra = 1
    readonly_fields = ("snippet",)

    @admin.display(description=_("paste into the body"))
    def snippet(self, obj):
        return f"![{obj.alt}]({obj.file.url})" if obj.file else ""


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    list_display = ("title", "offer", "published", "updated")
    list_editable = ("published",)
    list_filter = ("published", "offer")
    search_fields = ("title", "body")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [ArticleImageInline]


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    """Lista zgłoszeń z formularza: przegląd i status, bez edycji treści."""

    list_display = ("created", "name", "phone", "offer", "slot_date", "slot_from", "status")
    list_editable = ("status",)
    list_filter = ("status", "offer")
    search_fields = ("name", "phone")
    readonly_fields = (
        "created", "name", "phone", "level", "offer", "slot_date", "slot_from",
        "preferred", "message", "source",
    )

    def has_add_permission(self, request):
        # Zgłoszenia przychodzą tylko z formularza strony.
        return False


@admin.register(Like)
class LikeAdmin(admin.ModelAdmin):
    """Liczniki serc z kart „Zobacz w 3D”: podgląd i ręczna poprawka, gdy ktoś je nabije."""

    list_display = ("target", "count")
    search_fields = ("target",)


class VoucherBatchForm(forms.Form):
    """Kilka voucherów naraz: te same minuty, wzór, ważność i kupujący, każdy z własnym kodem."""

    design = forms.ChoiceField(label=_("design"), choices=Voucher.Design.choices)
    minutes = forms.TypedChoiceField(
        label=_("minutes"), choices=[(10, "10"), (15, "15")], coerce=int
    )
    count = forms.IntegerField(label=_("how many"), min_value=1, max_value=20, initial=1)
    # Pole daty w przeglądarce przyjmuje tylko RRRR-MM-DD; z formatem z ustawień zostaje puste.
    valid_until = forms.DateField(
        label=_("valid until"),
        widget=forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
    )
    buyer_email = forms.EmailField(label=_("buyer e-mail"), required=False)
    recipient = forms.CharField(label=_("recipient"), max_length=120, required=False)
    note = forms.CharField(
        label=_("note"), required=False, widget=forms.Textarea(attrs={"rows": 2})
    )


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    """Vouchery-prezenty: kod do sprawdzenia przy umawianiu lotu i jego status."""

    list_display = (
        "__str__", "minutes", "design", "valid_until", "status", "buyer_email", "recipient", "sold",
    )
    list_editable = ("status",)
    list_filter = ("status", "minutes", "design")
    search_fields = ("code", "buyer_email", "recipient")
    actions = ["print_vouchers"]

    def get_urls(self):
        view = self.admin_site.admin_view
        return [
            path("generate/", view(self.generate_view), name="www_voucher_generate"),
            path("print/", view(self.print_view), name="www_voucher_print"),
        ] + super().get_urls()

    def generate_view(self, request):
        if not self.has_add_permission(request):
            raise PermissionDenied
        # Ważność domyślnie rok, jak vouchery sprzedane 18.12.2026; do zmiany w formularzu.
        initial = {"valid_until": timezone.localdate() + timedelta(days=365)}
        form = VoucherBatchForm(request.POST or None, initial=initial)
        if form.is_valid():
            data = form.cleaned_data
            count = data.pop("count")
            with transaction.atomic():
                ids = [Voucher.objects.create(**data).pk for _ in range(count)]
            return redirect(f"{reverse('admin:www_voucher_print')}?ids={','.join(map(str, ids))}")
        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "form": form, "title": _("Generate vouchers"),
        }
        return TemplateResponse(request, "admin/www/voucher/generate.html", context)

    def print_view(self, request):
        """A4 do druku w domu: przeglądarka drukuje albo zapisuje PDF (serwer nie robi PDF-ów)."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        ids = [int(i) for i in request.GET.get("ids", "").split(",") if i.isdigit()]
        vouchers = list(Voucher.objects.filter(pk__in=ids).order_by("pk"))
        if not vouchers:
            raise Http404
        # Świąteczne karty mają własne style (_s.css), pozostałe wspólne (_e.css): nie da się ich
        # wydrukować na jednej stronie.
        families = {v.design in FESTIVE for v in vouchers}
        if len(families) > 1:
            self.message_user(
                request, _("Print Christmas and other designs separately."), messages.WARNING
            )
            return redirect("admin:www_voucher_changelist")
        return TemplateResponse(
            request, "www/voucher_druk.html", {"vouchers": vouchers, "festive": families.pop()}
        )

    @admin.action(description=_("Print selected vouchers"))
    def print_vouchers(self, request, queryset):
        ids = ",".join(str(pk) for pk in queryset.values_list("pk", flat=True))
        return redirect(f"{reverse('admin:www_voucher_print')}?ids={ids}")


FESTIVE = {Voucher.Design.BOMBKA, Voucher.Design.WSTAZKA, Voucher.Design.CHOINKA}
