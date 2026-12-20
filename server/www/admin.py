import smtplib
from collections import defaultdict
from datetime import timedelta

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.core.mail import EmailMessage
from django.db import transaction
from django.db.models import F, Value
from django.db.models.functions import Greatest
from django.http import Http404
from django.shortcuts import redirect
from django.template.loader import render_to_string
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _

from .models import (
    Article,
    ArticleImage,
    Inquiry,
    Like,
    Payee,
    QuoteSettings,
    Voucher,
    VoucherShop,
    months_later,
    payee_of,
)
from .sklep import order_url, send_order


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


class VoucherBatchForm(forms.ModelForm):
    """Kilka voucherów naraz: te same minuty, wzór, ważność i kupujący, każdy z własnym kodem."""

    count = forms.IntegerField(label=_("How many"), min_value=1, max_value=20, initial=1)
    send = forms.BooleanField(label=_("E-mail them to the buyer"), required=False)
    # Domyślnie czeka na wpłatę: „opłacony” zaznacza się, gdy przelew albo BLIK już doszedł.
    paid = forms.BooleanField(label=_("Paid"), required=False)
    user = None  # ustawia generate_view: czyje dane do przelewu

    class Meta:
        model = Voucher
        fields = [
            "design", "minutes", "count", "valid_until", "paid", "price", "buyer_email", "send",
            "recipient", "bearer", "invoice", "invoice_name", "invoice_address", "invoice_nip",
            "note",
        ]
        widgets = {
            # Wzór wybiera się z miniatur (szablon generate.html), nie z listy.
            "design": forms.RadioSelect,
            # Pole daty przyjmuje tylko RRRR-MM-DD; z formatem z ustawień zostaje puste.
            "valid_until": forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
            "note": forms.Textarea(attrs={"rows": 2}),
        }

    def clean_valid_until(self):
        # Literówka w roku dałaby karty nieważne od razu po wydruku.
        date = self.cleaned_data["valid_until"]
        if date < timezone.localdate():
            raise forms.ValidationError(_("The date is in the past."))
        return date

    def clean(self):
        data = super().clean()
        if data.get("send") and not data.get("buyer_email"):
            self.add_error("buyer_email", _("Enter the e-mail to send the vouchers to."))
        if not data.get("paid"):
            if not data.get("price"):
                self.add_error("price", _("Enter the price to pay."))
            if not payee_of(self.user):
                self.add_error("paid", _("Add your transfer details first (Transfer details)."))
        return data


def send_vouchers(vouchers):
    """Jeden mail na adres kupującego, z linkami do druku wszystkich jego voucherów.

    Błąd przy jednym adresie nie zatrzymuje pozostałych: zwraca (wysłane, {adres: błąd}).
    """
    by_email = defaultdict(list)
    for v in vouchers:
        by_email[v.buyer_email].append(v)
    sent, failed = [], {}
    for email, group in by_email.items():
        body = render_to_string(
            "www/email/vouchery.txt", {"vouchers": group, "site": settings.SITE_URL}
        )
        try:
            EmailMessage("Twoje vouchery Made4: Pierwszy lot z coachem", body, to=[email]).send()
        except (OSError, smtplib.SMTPException, ValueError) as e:
            failed[email] = e
            continue
        Voucher.objects.filter(pk__in=[v.pk for v in group]).update(sent=timezone.now())
        sent.append(email)
    return sent, failed


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    """Vouchery-prezenty: kod do sprawdzenia przy umawianiu lotu i jego status."""

    list_display = (
        "__str__", "minutes", "design", "valid_until", "status", "buyer_email", "recipient", "sold",
        "sent", "invoice", "invoice_issued", "instructor",
    )
    list_editable = ("status", "invoice_issued")
    list_filter = ("status", "invoice", "invoice_issued", "minutes", "design")
    search_fields = ("code", "buyer_email", "recipient", "invoice_name", "invoice_nip")
    # Kod powstaje sam przy zapisie (generator, „Dodaj voucher”); ręcznie się go nie wpisuje.
    readonly_fields = ("code", "sent", "order_link")
    actions = ["mark_paid", "print_vouchers", "email_vouchers"]

    @admin.display(description=_("transfer details page"))
    def order_link(self, obj):
        """Strona z danymi do przelewu i QR: do przekazania kupującemu, gdy nie ma maila."""
        if obj.pk and obj.status == Voucher.Status.UNPAID:
            return format_html('<a href="{0}" target="_blank">{0}</a>', order_url(obj))
        return "–"

    def get_queryset(self, request):
        """Instruktor widzi swoje vouchery, admin wszystkie."""
        qs = super().get_queryset(request)
        return qs if request.user.is_superuser else qs.filter(instructor=request.user)

    def get_list_filter(self, request):
        f = self.list_filter
        return (*f, "instructor") if request.user.is_superuser else f

    def get_readonly_fields(self, request, obj=None):
        ro = self.readonly_fields
        return ro if request.user.is_superuser else (*ro, "instructor")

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
        initial = {"minutes": 15, "valid_until": timezone.localdate() + timedelta(days=365)}
        form = VoucherBatchForm(request.POST or None, initial=initial)
        form.user = request.user
        if form.is_valid():
            skip = ("count", "send", "paid")
            data = {f: form.cleaned_data[f] for f in form.Meta.fields if f not in skip}
            data["instructor"] = request.user
            if not form.cleaned_data["paid"]:
                count = form.cleaned_data["count"]
                with transaction.atomic():
                    batch = [Voucher.objects.create(**data, status=Voucher.Status.UNPAID)
                             for _ in range(count)]
                v = batch[0]
                if count > 1:
                    # Strona zamówienia i tytuł przelewu są na jeden numer: przy kilku naraz nic
                    # nie wysyłamy, wpłatę zaznacza się na liście akcją „Oznacz jako opłacone”.
                    self.message_user(request, _(
                        "Vouchers %(ids)s await payment (%(total)s zł in total). Nothing was "
                        "e-mailed: give the buyer the transfer details yourself, then select them "
                        "on the list and mark them as paid."
                    ) % {"ids": ", ".join(str(b.pk) for b in batch), "total": v.price * count},
                        messages.SUCCESS)
                    return redirect("admin:www_voucher_changelist")
                # Bez e-maila nic nie wysyłamy: link do strony z danymi do przelewu przekazuje się
                # samemu (jest też w formularzu vouchera).
                if not v.buyer_email:
                    self.message_user(request, _("Voucher %(v)s awaits payment. Send the buyer the "
                                                 "transfer details yourself: %(url)s")
                                      % {"v": v.pk, "url": order_url(v)}, messages.SUCCESS)
                    return redirect("admin:www_voucher_changelist")
                sent = send_order(v, VoucherShop.load())
                if sent["mailed"]:
                    self.message_user(request, _("Voucher %(v)s awaits payment; transfer details "
                                                 "went to %(email)s.")
                                      % {"v": v.pk, "email": v.buyer_email}, messages.SUCCESS)
                else:
                    self.message_user(request, _("Voucher %(v)s awaits payment, but the e-mail did "
                                                 "not go out. Send the buyer this link: %(url)s")
                                      % {"v": v.pk, "url": sent["url"]}, messages.WARNING)
                return redirect("admin:www_voucher_changelist")
            with transaction.atomic():
                ids = [Voucher.objects.create(**data).pk for _ in range(form.cleaned_data["count"])]
            if form.cleaned_data["send"]:
                self.send(request, Voucher.objects.filter(pk__in=ids))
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
        ids = [int(i) for i in request.GET.get("ids", "").split(",") if i.isdecimal()]
        # Nieopłacony kod nie wychodzi na papier: obiecujemy go dopiero po wpłacie.
        vouchers = list(
            self.get_queryset(request).filter(pk__in=ids)
            .exclude(status=Voucher.Status.UNPAID).order_by("pk")
        )
        if not vouchers:
            raise Http404
        # Świąteczne karty mają własne style (_s.css), pozostałe wspólne (_e.css): nie da się ich
        # wydrukować na jednej stronie.
        families = {v.festive for v in vouchers}
        if len(families) > 1:
            self.message_user(
                request, _("Print Christmas and other designs separately."), messages.WARNING
            )
            return redirect("admin:www_voucher_changelist")
        return TemplateResponse(request, "www/voucher_druk.html", {
            "vouchers": vouchers, "festive": families.pop(),
            "back_url": reverse("admin:www_voucher_changelist"),
        })

    def has_delete_permission(self, request, obj=None):
        # Instruktor kasuje tylko nieopłacone: sprzedany kod to ślad wpłaty i faktury.
        if obj and not request.user.is_superuser and obj.status != Voucher.Status.UNPAID:
            return False
        return super().has_delete_permission(request, obj)

    def save_model(self, request, obj, form, change):
        # Status przestawiony ręcznie z „czeka na wpłatę” (też na liście) to ta sama wpłata,
        # co akcja „Oznacz jako opłacone”: ważność od dziś i voucher mailem.
        paid = (change and obj.status != Voucher.Status.UNPAID
                and form.initial.get("status") == Voucher.Status.UNPAID)
        if paid:
            obj.status = Voucher.Status.UNPAID
        if not change and not obj.instructor:
            obj.instructor = request.user
        super().save_model(request, obj, form, change)
        if paid:
            self.mark_paid(request, Voucher.objects.filter(pk=obj.pk))

    @admin.action(description=_("Mark as paid: activate and e-mail to the buyer"))
    def mark_paid(self, request, queryset):
        """Przelew doszedł: ważność co najmniej 10 miesięcy od wpłaty (regulamin; dłuższą datę
        z generatora zostawia), voucher idzie mailem."""
        today = timezone.localdate()
        ids = list(queryset.filter(status=Voucher.Status.UNPAID).values_list("pk", flat=True))
        if not ids:
            self.message_user(request, _("None of the selected vouchers awaits payment."),
                              messages.WARNING)
            return
        Voucher.objects.filter(pk__in=ids).update(
            status=Voucher.Status.ACTIVE, sold=today,
            valid_until=Greatest(F("valid_until"), Value(months_later(today, 10))),
        )
        self.send(request, Voucher.objects.filter(pk__in=ids))

    @admin.action(description=_("Print selected vouchers"))
    def print_vouchers(self, request, queryset):
        ids = ",".join(str(pk) for pk in queryset.values_list("pk", flat=True))
        return redirect(f"{reverse('admin:www_voucher_print')}?ids={ids}")

    @admin.action(description=_("E-mail selected vouchers to the buyer"))
    def email_vouchers(self, request, queryset):
        self.send(request, queryset)

    def send(self, request, queryset):
        """Wysyłka z komunikatem: brak poczty, brak adresu i błąd SMTP mówią, co się stało."""
        if not settings.EMAIL_HOST:
            self.message_user(request, _("E-mail is not configured on the server (EMAIL_HOST)."),
                              messages.ERROR)
            return
        # Wykorzystany albo anulowany ma link do druku 404: takich nie wysyłamy.
        live = queryset.filter(status__in=[Voucher.Status.ACTIVE, Voucher.Status.BOOKED])
        skipped = queryset.exclude(pk__in=live.exclude(buyer_email="").values("pk"))
        if skipped.exists():
            self.message_user(request, _("Not sent (no buyer e-mail, used or cancelled): %(codes)s")
                              % {"codes": ", ".join(map(str, skipped))}, messages.WARNING)
        sent, failed = send_vouchers(live.exclude(buyer_email="").order_by("pk"))
        if sent:
            self.message_user(request, _("E-mails sent to: %(emails)s")
                              % {"emails": ", ".join(sent)}, messages.SUCCESS)
        for email, e in failed.items():
            self.message_user(request, _("Sending to %(email)s failed: %(error)s")
                              % {"email": email, "error": e}, messages.ERROR)


@admin.register(QuoteSettings, VoucherShop)
class SingleRowAdmin(admin.ModelAdmin):
    """Jeden wiersz, jak `PlayerSettingsAdmin`: lista od razu otwiera formularz."""

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        if not self.has_view_or_change_permission(request):
            raise PermissionDenied
        return redirect(f"admin:www_{self.model._meta.model_name}_change", self.model.load().pk)


@admin.register(Payee)
class PayeeAdmin(admin.ModelAdmin):
    """Dane do przelewu: instruktor wpisuje swoje (jedne), admin widzi wszystkich."""

    list_display = ("user", "account_name", "account_number", "blik_phone")

    def get_queryset(self, request):
        qs = super().get_queryset(request)
        return qs if request.user.is_superuser else qs.filter(user=request.user)

    def get_exclude(self, request, obj=None):
        return () if request.user.is_superuser else ("user",)

    def has_add_permission(self, request):
        return super().has_add_permission(request) and (
            request.user.is_superuser or not Payee.objects.filter(user=request.user).exists()
        )

    def save_model(self, request, obj, form, change):
        if not request.user.is_superuser:
            obj.user = request.user
        super().save_model(request, obj, form, change)
