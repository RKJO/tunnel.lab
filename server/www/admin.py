import smtplib
from collections import defaultdict
from datetime import timedelta

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.core.mail import EmailMessage
from django.db import transaction
from django.http import Http404
from django.shortcuts import redirect
from django.template.loader import render_to_string
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from . import sklep
from .models import (
    MIN_MINUTES,
    MINUTES_PRESETS,
    MINUTES_STEP,
    Article,
    ArticleImage,
    Inquiry,
    Like,
    QuoteSettings,
    Voucher,
    VoucherShop,
    months_later,
    normalize_code,
)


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
    paid = forms.TypedChoiceField(
        label=_("Payment"), coerce=lambda v: v == "1", initial="1", widget=forms.RadioSelect,
        required=False, empty_value=True,
        choices=[("1", _("Paid")), ("0", _("To be paid: e-mail with transfer details"))],
    )
    send = forms.BooleanField(label=_("E-mail them to the buyer"), required=False)

    class Meta:
        model = Voucher
        fields = [
            "design", "minutes", "count", "paid", "price", "valid_until", "buyer_email", "send",
            "personal", "recipient", "note",
        ]
        widgets = {
            # Liczba co 5 z podpowiedziami (przyciski w generate.html), nie lista rozwijana.
            "minutes": forms.NumberInput(attrs={"min": MIN_MINUTES, "step": MINUTES_STEP}),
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
        if data.get("paid") is False:
            # Bez ceny z formularza bierze cennik sklepu (o ile ma cenę dla tych minut).
            if not data.get("price"):
                data["price"] = VoucherShop.load().prices().get(data.get("minutes"))
            if not data.get("price"):
                self.add_error("price", _("Enter the price to be paid."))
            if data.get("send") and not VoucherShop.load().nrb:
                self.add_error(None, _("Set the account number in the voucher shop first."))
        return data


def send_payment_request(vouchers):
    """Vouchery „do zapłaty” z generatora: jeden mail na kupującego, z sumą i danymi do przelewu.

    Kodów w mailu nie ma, jak przy zamówieniu ze strony: przyjdą po wpłacie (`mark_paid`).
    """
    shop = VoucherShop.load()
    today = timezone.localdate()
    by_email = defaultdict(list)
    for v in vouchers:
        by_email[v.buyer_email].append(v)
    sent, failed = [], {}
    for email, group in by_email.items():
        title = sklep.title(group)
        body = render_to_string("www/email/do_zaplaty.txt", {
            "vouchers": group, "shop": shop, "title": title,
            "total": sum(v.price for v in group), "due": today + timedelta(days=shop.pay_days),
            "site": settings.SITE_URL, "url": settings.SITE_URL + sklep.order_url(group),
        })
        try:
            EmailMessage(f"{title}: dane do przelewu", body, to=[email]).send()
        except (OSError, smtplib.SMTPException, ValueError) as e:
            failed[email] = e
            continue
        sent.append(email)
    return sent, failed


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
            "www/email/vouchery.txt", {
                "vouchers": group, "site": settings.SITE_URL,
                "personal": any(v.personal for v in group),
            }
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
        "__str__", "minutes", "design", "valid_until", "status", "buyer_email", "personal",
        "recipient", "sold",
        "sent",
    )
    list_editable = ("status",)
    list_filter = ("status", "minutes", "design")
    search_fields = ("code", "buyer_email", "recipient")
    # Kod powstaje sam przy zapisie (generator, „Dodaj voucher”); ręcznie się go nie wpisuje.
    readonly_fields = ("code", "sent")
    actions = ["mark_paid", "print_vouchers", "email_vouchers"]

    def get_urls(self):
        view = self.admin_site.admin_view
        return [
            path("generate/", view(self.generate_view), name="www_voucher_generate"),
            path("print/", view(self.print_view), name="www_voucher_print"),
            path("check/", view(self.check_view), name="www_voucher_check"),
        ] + super().get_urls()

    def generate_view(self, request):
        if not self.has_add_permission(request):
            raise PermissionDenied
        # Ważność domyślnie rok, jak vouchery sprzedane 18.12.2026; do zmiany w formularzu.
        initial = {"minutes": 15, "valid_until": timezone.localdate() + timedelta(days=365)}
        form = VoucherBatchForm(request.POST or None, initial=initial)
        if form.is_valid():
            skip = ("count", "send", "paid")
            data = {f: form.cleaned_data[f] for f in form.Meta.fields if f not in skip}
            paid = form.cleaned_data["paid"]
            if not paid:
                data["status"] = Voucher.Status.UNPAID
            with transaction.atomic():
                ids = [Voucher.objects.create(**data).pk for _ in range(form.cleaned_data["count"])]
            vouchers = Voucher.objects.filter(pk__in=ids).order_by("pk")
            if paid:
                if form.cleaned_data["send"]:
                    self.send(request, vouchers)
                ids = ",".join(map(str, ids))
                return redirect(f"{reverse('admin:www_voucher_print')}?ids={ids}")
            # Nieopłaconego nie drukujemy (print_view go pomija): wracamy na listę.
            codes = ", ".join(map(str, vouchers))
            self.message_user(request, _("Vouchers await payment: %(codes)s. After the transfer "
                                         "use “Mark as paid”.") % {"codes": codes},
                              messages.SUCCESS)
            if form.cleaned_data["send"]:
                self.send(request, vouchers, payment=True)
            return redirect("admin:www_voucher_changelist")
        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "form": form, "title": _("Generate vouchers"),
            "minute_presets": MINUTES_PRESETS,
        }
        return TemplateResponse(request, "admin/www/voucher/generate.html", context)

    # Przy umawianiu i po locie: kod z kartki albo z telefonu klienta → status jednym kliknięciem.
    CHECK_MOVES = {
        Voucher.Status.ACTIVE: (Voucher.Status.BOOKED, Voucher.Status.USED),
        Voucher.Status.BOOKED: (Voucher.Status.USED, Voucher.Status.ACTIVE),
    }

    def check_view(self, request):
        """Sprawdzenie kodu: czy istnieje, czy opłacony i ważny; zmiana na umówiony/wykorzystany."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        raw = (request.POST if request.method == "POST" else request.GET).get("code", "")
        code = normalize_code(raw)
        found = Voucher.objects.filter(code=code).first() if code else None
        if request.method == "POST":
            if not self.has_change_permission(request):
                raise PermissionDenied
            target = request.POST.get("status")
            if found and target in self.CHECK_MOVES.get(found.status, ()):
                found.status = target
                found.save(update_fields=["status"])
                self.message_user(request, _("Voucher %(code)s: %(status)s.")
                                  % {"code": found, "status": found.get_status_display()},
                                  messages.SUCCESS)
            return redirect(f"{reverse('admin:www_voucher_check')}?code={code}")
        today = timezone.localdate()
        moves = [(s, Voucher.Status(s).label) for s in self.CHECK_MOVES.get(found.status, ())] \
            if found else []
        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "title": _("Check a voucher"),
            "code": raw.strip(), "voucher": found,
            "expired": bool(found) and found.status == Voucher.Status.ACTIVE
            and found.valid_until < today,
            "moves": moves if self.has_change_permission(request) else [],
        }
        return TemplateResponse(request, "admin/www/voucher/check.html", context)

    def print_view(self, request):
        """A4 do druku w domu: przeglądarka drukuje albo zapisuje PDF (serwer nie robi PDF-ów)."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        ids = [int(i) for i in request.GET.get("ids", "").split(",") if i.isdecimal()]
        # Nieopłacony kod nie wychodzi na papier: obiecujemy go dopiero po wpłacie.
        vouchers = list(
            Voucher.objects.filter(pk__in=ids).exclude(status=Voucher.Status.UNPAID).order_by("pk")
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

    def save_model(self, request, obj, form, change):
        # Status przestawiony ręcznie z „czeka na wpłatę” (też na liście) to ta sama wpłata,
        # co akcja „Oznacz jako opłacone”: ważność od dziś i voucher mailem.
        paid = (change and obj.status != Voucher.Status.UNPAID
                and form.initial.get("status") == Voucher.Status.UNPAID)
        if paid:
            obj.status = Voucher.Status.UNPAID
        super().save_model(request, obj, form, change)
        if paid:
            self.mark_paid(request, Voucher.objects.filter(pk=obj.pk))

    @admin.action(description=_("Mark as paid: activate and e-mail to the buyer"))
    def mark_paid(self, request, queryset):
        """Przelew doszedł: voucher idzie mailem. Zamówienie ze strony: ważność 10 miesięcy od
        wpłaty (regulamin); z generatora zostaje data ustawiona przy generowaniu."""
        today = timezone.localdate()
        unpaid = queryset.filter(status=Voucher.Status.UNPAID)
        ids = list(unpaid.values_list("pk", flat=True))
        if not ids:
            self.message_user(request, _("None of the selected vouchers awaits payment."),
                              messages.WARNING)
            return
        Voucher.objects.filter(pk__in=ids, ordered_online=True).update(
            valid_until=months_later(today, 10)
        )
        Voucher.objects.filter(pk__in=ids).update(status=Voucher.Status.ACTIVE, sold=today)
        self.send(request, Voucher.objects.filter(pk__in=ids))

    @admin.action(description=_("Print selected vouchers"))
    def print_vouchers(self, request, queryset):
        ids = ",".join(str(pk) for pk in queryset.values_list("pk", flat=True))
        return redirect(f"{reverse('admin:www_voucher_print')}?ids={ids}")

    @admin.action(description=_("E-mail selected vouchers to the buyer"))
    def email_vouchers(self, request, queryset):
        self.send(request, queryset)

    def send(self, request, queryset, payment=False):
        """Wysyłka z komunikatem: brak poczty, brak adresu i błąd SMTP mówią, co się stało.

        `payment`: nieopłacone, mail z danymi do przelewu zamiast linków do druku.
        """
        if not settings.EMAIL_HOST:
            self.message_user(request, _("E-mail is not configured on the server (EMAIL_HOST)."),
                              messages.ERROR)
            return
        # Wykorzystany albo anulowany ma link do druku 404: takich nie wysyłamy.
        statuses = ([Voucher.Status.UNPAID] if payment
                    else [Voucher.Status.ACTIVE, Voucher.Status.BOOKED])
        live = queryset.filter(status__in=statuses)
        skipped = queryset.exclude(pk__in=live.exclude(buyer_email="").values("pk"))
        if skipped.exists():
            self.message_user(request, _("Not sent (no buyer e-mail, used or cancelled): %(codes)s")
                              % {"codes": ", ".join(map(str, skipped))}, messages.WARNING)
        deliver = send_payment_request if payment else send_vouchers
        sent, failed = deliver(live.exclude(buyer_email="").order_by("pk"))
        if sent:
            self.message_user(request, _("E-mails sent to: %(emails)s")
                              % {"emails": ", ".join(sent)}, messages.SUCCESS)
        for email, e in failed.items():
            self.message_user(request, _("Sending to %(email)s failed: %(error)s")
                              % {"email": email, "error": e}, messages.ERROR)


@admin.register(QuoteSettings)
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


class VoucherShopForm(forms.ModelForm):
    designs = forms.MultipleChoiceField(
        label=_("Designs on the site"), choices=Voucher.Design.choices, required=False,
        widget=forms.CheckboxSelectMultiple,
    )

    class Meta:
        model = VoucherShop
        fields = [
            "enabled", "festive", "designs", "price_10", "price_15", "account_name",
            "account_number", "blik_phone", "pay_days",
        ]


@admin.register(VoucherShop)
class VoucherShopAdmin(SingleRowAdmin):
    form = VoucherShopForm
