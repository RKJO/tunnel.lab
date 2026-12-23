"""Galeria zdjęć na vouchery: zapis z Laboratorium (API) i ekran w panelu."""

from uuid import uuid4

from django import forms
from django.contrib import admin
from django.templatetags.static import static
from django.utils.html import format_html
from django.utils.text import capfirst
from django.utils.translation import gettext_lazy as _
from rest_framework.decorators import api_view, parser_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from library.views import image_kind

from .models import VoucherPhoto

PHOTO_JS = static("www/voucher/zdjecie.js") + "?v=2"


class VoucherPhotoForm(forms.ModelForm):
    class Meta:
        model = VoucherPhoto
        fields = ["file", "name", "scenery", "credit"]
        widgets = {
            # Większe zdjęcie zmniejsza przeglądarka, static/www/voucher/zdjecie.js.
            "file": forms.FileInput(attrs={
                "accept": "image/jpeg,image/png,image/webp", "data-zdjecie": "",
            }),
            "credit": forms.Textarea(attrs={"rows": 4}),
        }

    def clean_file(self):
        """Rodzaj po zawartości, nazwa losowa: po usunięciu zdjęcia adres nie wraca z innym."""
        file = self.cleaned_data["file"]
        kind = image_kind(file)
        if kind is None:
            raise forms.ValidationError(_("The photo must be a JPEG, PNG or WebP up to 2 MB."))
        file.name = f"{uuid4().hex}.{kind}"
        return file


@api_view(["POST"])
@parser_classes([MultiPartParser])
def voucher_photos(request):
    """„Zdjęcie na voucher” z Laboratorium: plik, nazwa i sceneria."""
    if not request.user.has_perm("www.add_voucher"):
        raise PermissionDenied
    form = VoucherPhotoForm(request.POST, request.FILES)
    if not form.is_valid():
        return Response({"detail": " ".join(sum(form.errors.values(), []))}, status=400)
    photo = form.save()
    return Response({"id": photo.pk, "name": photo.name}, status=201)


class LikeVouchers:
    """Uprawnienia jak przy voucherach: kto je wystawia, układa też karty."""

    def has_add_permission(self, request):
        return request.user.has_perm("www.add_voucher")

    def has_change_permission(self, request, obj=None):
        return request.user.has_perm("www.change_voucher")

    def has_delete_permission(self, request, obj=None):
        return request.user.has_perm("www.delete_voucher")

    def has_view_permission(self, request, obj=None):
        return request.user.has_perm("www.view_voucher")


@admin.register(VoucherPhoto)
class VoucherPhotoAdmin(LikeVouchers, admin.ModelAdmin):
    """Kafle zamiast tabeli: templates/admin/www/voucherphoto/change_list.html."""

    form = VoucherPhotoForm
    list_per_page = 60
    actions = None

    class Media:
        js = [PHOTO_JS]

    def changelist_view(self, request, extra_context=None):
        title = capfirst(self.opts.verbose_name_plural)
        return super().changelist_view(request, {"title": title, **(extra_context or {})})

    @admin.display(description=_("photo"))
    def picture(self, obj):
        return format_html('<img src="{}" alt="" style="max-width: min(100%, 420px)">',
                           obj.file.url)

    @admin.display(description=_("On the print"), empty_value="-")
    def credits(self, obj):
        return obj.credits

    def get_fields(self, request, obj=None):
        fields = ["name", "scenery", "credit"]
        return ["picture", *fields, "credits"] if obj else ["file", *fields]

    def get_readonly_fields(self, request, obj=None):
        return ["picture", "credits"] if obj else []
