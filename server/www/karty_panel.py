"""Karty voucherów składane w panelu: lista z podglądami i ekran karty."""

from django import forms
from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.core.files.base import ContentFile
from django.db.models import Q
from django.forms.models import model_to_dict
from django.http import FileResponse, Http404
from django.urls import path
from django.utils.text import capfirst
from django.utils.translation import gettext_lazy as _

from library.models import Clip, Formation, Pose, Sequence

from .karty import OCCASIONS
from .models import CardPhoto, Voucher, VoucherCard, VoucherPhoto
from .zdjecia import PHOTO_JS, LikeVouchers, VoucherPhotoForm

COVERS = {"pose": Pose, "clip": Clip, "formation": Formation, "sequence": Sequence}


def with_cover(model, user):
    """Okładki, które widać w aplikacji: publiczne i własne."""
    records = model.objects.exclude(cover="")
    return records if user.is_superuser else records.filter(Q(published=True) | Q(author=user))


def find(pick, user):
    """„photo:5” to zdjęcie z galerii, „pose:12” to pozycja z okładką; `None`, gdy go nie ma."""
    kind, pk = pick.partition(":")[::2]
    if not pk.isdecimal():
        return None
    if kind == "photo":
        return VoucherPhoto.objects.filter(pk=pk).first()
    return with_cover(COVERS[kind], user).filter(pk=pk).first() if kind in COVERS else None


def slider(name, low, high):
    return CardPhoto._meta.get_field(name).formfield(
        min_value=low, max_value=high, widget=forms.NumberInput(attrs={"type": "range"})
    )


class VoucherCardForm(forms.ModelForm):
    # „photo:5” z galerii albo „pose:12” z okładki; kafle rysuje szablon.
    pick = forms.CharField(required=False)
    upload = forms.FileField(
        label=_("or upload a file"), required=False, widget=VoucherPhotoForm.Meta.widgets["file"]
    )
    # Wybrane zdjęcie WebP zamienione na JPEG w przeglądarce (karta-panel.js), do maili.
    jpeg = forms.FileField(required=False)
    x, y, zoom = slider("x", 0, 100), slider("y", 0, 100), slider("zoom", 100, 300)

    class Meta:
        model = VoucherCard
        fields = ["name", "layout", "color", "title", "text", "occasion", "for_sale", "order"]
        widgets = {
            "layout": forms.RadioSelect, "color": forms.RadioSelect,
            "text": forms.Textarea(attrs={"rows": 2}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance.pk:
            photo = self.instance.photos.all()[0]
            self.initial |= {"pick": f"photo:{photo.photo_id}", "x": photo.x, "y": photo.y,
                             "zoom": photo.zoom}

    def clean(self):
        data = super().clean()
        file = data.get("upload")
        found = None if file else find(data.get("pick", ""), self.user)
        if not (found or file):
            raise forms.ValidationError(_("Choose a photo or upload a file."))
        about, kept = {"name": data.get("name", "")}, None
        if isinstance(found, VoucherPhoto):
            self.photo, file = found, data.get("jpeg")
            if not file or not found.file.name.endswith(".webp"):
                return data
            # To samo zdjęcie w innym formacie. Stary plik zostaje: linkują do niego wysłane maile.
            about, kept = model_to_dict(found, ["name", "scenery", "credit"]), found
        elif found:
            about, file = {"name": found.data.get("name", found.slug)[:120]}, data.get("jpeg")
            if not found.cover.storage.exists(found.cover.name):
                raise forms.ValidationError(_("This cover has no file. Choose another photo."))
            if not file:
                with found.cover.open() as cover:
                    file = ContentFile(cover.read(), "cover")
        # Okładka to kopia: nowa okładka pozycji nie zmienia karty.
        form = VoucherPhotoForm(about, {"file": file}, instance=kept)
        if not form.is_valid():
            raise forms.ValidationError(form.errors["file"])
        self.photo = form.save(commit=False)
        return data


@admin.register(VoucherCard)
class VoucherCardAdmin(LikeVouchers, admin.ModelAdmin):
    """Szablony: templates/admin/www/vouchercard/."""

    form = VoucherCardForm
    actions = None

    class Media:
        js = [PHOTO_JS]

    def get_queryset(self, request):
        return super().get_queryset(request).filter(archived=False)

    def get_form(self, request, *args, **kwargs):
        form = super().get_form(request, *args, **kwargs)
        form.user = request.user
        return form

    def get_urls(self):
        view = self.admin_site.admin_view(self.photo_view)
        return [path("photo/<str:pick>/", view, name="www_vouchercard_photo"), *super().get_urls()]

    def photo_view(self, request, pick):
        """Plik zdjęcia z adresu panelu: z `MEDIA_URL` (made4.pl) skrypt nie może go przerobić."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        found = find(pick, request.user)
        file = found and (found.file if isinstance(found, VoucherPhoto) else found.cover)
        if not file or not file.storage.exists(file.name):
            raise Http404
        return FileResponse(file.open())

    def changelist_view(self, request, extra_context=None):
        title = capfirst(self.opts.verbose_name_plural)
        return super().changelist_view(request, {"title": title, **(extra_context or {})})

    def changeform_view(self, request, object_id=None, form_url="", extra_context=None):
        return super().changeform_view(request, object_id, form_url, {
            # Pusta karta na każdą okazję; zdjęcie, układ i teksty wstawia karta-panel.js.
            "samples": [
                Voucher(occasion=o, minutes=Voucher.FIXED_MINUTES.get(o, 10), code="EWCARDK4",
                        design=Voucher.Design.OWN, own_card=VoucherCard())
                for o in OCCASIONS
            ],
            "title": capfirst(self.opts.verbose_name),
            "photos": VoucherPhoto.objects.all(),
            "covers": [(kind, model._meta.verbose_name_plural, with_cover(model, request.user))
                       for kind, model in COVERS.items()],
            # Po zapisie karta może mieć nowy numer, a stary adres prowadzi donikąd.
            "show_save_and_continue": False, "show_save_and_add_another": False,
            **(extra_context or {}),
        })

    def get_deleted_objects(self, objs, request):
        return [str(obj) for obj in objs], {}, set(), []  # wystawione vouchery nie blokują

    def delete_model(self, request, obj):
        """Karta wystawionego vouchera tylko znika z listy: jego wydruk zostaje."""
        if obj.vouchers.exists():
            VoucherCard.objects.filter(pk=obj.pk).update(archived=True, for_sale=False)
        else:
            obj.delete()

    def save_model(self, request, obj, form, change):
        form.photo.save()
        frame = {name: form.cleaned_data[name] for name in ("x", "y", "zoom")}
        obj.save_version([CardPhoto(photo=form.photo, **frame)])
