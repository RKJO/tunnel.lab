import re
import smtplib
from functools import partial

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.contrib.admin import widgets
from django.core.exceptions import PermissionDenied
from django.core.mail import EmailMessage
from django.db import models, transaction
from django.http import Http404
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.formats import number_format
from django.utils.html import format_html
from django.utils.http import urlencode
from django.utils.translation import gettext_lazy as _

from . import karty_panel, sklep, zdjecia  # noqa: F401  (rejestrują karty i galerię zdjęć)
from .faktury import invoices_view
from .models import (
    DESIGNS,
    Article,
    ArticleImage,
    Inquiry,
    Like,
    Payee,
    QuoteSettings,
    SocialPost,
    Voucher,
    VoucherShop,
    check_flight,
    default_valid_until,
    normalize_code,
)
from .sklep import (
    WishesField,
    cards,
    order_subject,
    order_text,
    order_url,
    voucher_mail,
    voucher_text,
)
from .wzory import DesignMixin, fits

VOUCHER_SUBJECT = "Twoje vouchery Made4: Pierwszy lot z coachem"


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


@admin.register(SocialPost)
class SocialPostAdmin(admin.ModelAdmin):
    list_display = ("title", "number", "kind", "status", "date")
    list_editable = ("status", "date")
    list_filter = ("status", "kind")
    search_fields = ("title", "note")


@admin.register(Like)
class LikeAdmin(admin.ModelAdmin):
    """Liczniki serc z kart „Zobacz w 3D”: podgląd i ręczna poprawka, gdy ktoś je nabije."""

    list_display = ("target", "count")
    search_fields = ("target",)


class VoucherForm(DesignMixin, forms.ModelForm):
    """Zwykły formularz vouchera, z kartami z panelu na liście wzorów."""


class VoucherBatchForm(DesignMixin, forms.ModelForm):
    """Kilka voucherów naraz: te same minuty, wzór, ważność i kupujący, każdy z własnym kodem."""

    count = forms.IntegerField(label=_("How many"), min_value=1, max_value=20, initial=1)
    # Wzór wybiera się z miniatur (szablon generate.html), nie z listy.
    design = forms.ChoiceField(label=_("design"), widget=forms.RadioSelect)
    # Domyślnie nieaktywny: aktywuje się go po rozliczeniu (gotówka, przelew albo BLIK).
    active = forms.BooleanField(label=_("Activate now"), required=False)

    # Otwarta jest jedna część naraz, najwyżej z sześcioma polami.
    PARTS = {
        "Voucher": ["occasion", "minutes", "count", "recipient", "wishes", "bearer"],
        "Wzór karty": ["design"],
        "Kupujący i wpłata": ["buyer_name", "buyer_email", "valid_until", "active", "note"],
        "Faktura": ["invoice", "invoice_name", "invoice_address", "invoice_nip"],
    }

    class Meta:
        model = Voucher
        fields = [
            "design", "occasion", "minutes", "count", "valid_until", "active", "buyer_name",
            "buyer_email", "recipient", "wishes", "bearer", "invoice", "invoice_name",
            "invoice_address", "invoice_nip", "note",
        ]
        field_classes = {"wishes": WishesField}  # najwyżej 5 linii, jak w sklepie
        widgets = {
            # Pole daty przyjmuje tylko RRRR-MM-DD; z formatem z ustawień zostaje puste.
            "valid_until": forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
            "note": forms.Textarea(attrs={"rows": 2}),
            "wishes": forms.Textarea(attrs={"rows": 3}),
        }

    def clean_valid_until(self):
        # Literówka w roku dałaby karty nieważne od razu po wydruku.
        date = self.cleaned_data["valid_until"]
        if date < timezone.localdate():
            raise forms.ValidationError(_("The date is in the past."))
        return date

    @property
    def parts(self):
        """Części po kolei; otwarta pierwsza z błędem, bez błędów pierwsza."""
        parts = [{"title": title, "fields": [self[name] for name in names],
                  # Braki w danych do faktury zgłasza `Voucher.clean`, bez nazwy pola.
                  "wrong": any(name in self.errors for name in names) or (
                      "invoice" in names and self.data.get("invoice") and self.non_field_errors())}
                 for title, names in self.PARTS.items()]
        next((p for p in parts if p["wrong"]), parts[0])["open"] = True
        return parts


class FlightForm(forms.ModelForm):
    """Termin lotu na ekranie „Sprawdź voucher”; puste pola też przechodzą."""

    class Meta:
        model = Voucher
        fields = ["flight_date", "flight_time", "flight_place"]
        widgets = {
            "flight_date": forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
            "flight_time": forms.TimeInput(format="%H:%M", attrs={"type": "time"}),
        }

    def clean(self):
        day = self.cleaned_data.get("flight_date")
        if day and day < timezone.localdate():
            self.add_error("flight_date", _("The date is in the past."))
        if not self.errors:
            check_flight(*(self.cleaned_data[f] for f in self.Meta.fields))
        return self.cleaned_data

    def _post_clean(self):
        """Bez `Voucher.clean`: braki w danych do faktury nie blokują umówienia lotu."""


def url_ids(request):
    return [int(i) for i in request.GET.get("ids", "").split(",") if i.isdecimal()]


def mail_redirect(ids):
    """Ekran z mailem dla tych voucherów albo None, gdy nie ma czego wysłać."""
    if ids:
        return redirect(f"{reverse('admin:www_voucher_mail')}?ids={','.join(map(str, ids))}")
    return None
# Kartę zmienia też kupujący (sklep.save_card), a swój adres wpisuje obdarowana osoba (/v/KOD).
CARD_FIELDS = {"design", "recipient", "wishes", "bearer", "recipient_email"}


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    """Vouchery-prezenty: kod do sprawdzenia przy umawianiu lotu i jego status."""

    form = VoucherForm
    list_display = (
        "__str__", "minutes", "occasion", "design", "valid_until", "status", "buyer_name",
        "buyer_email", "recipient", "sold",
        "sent", "price", "invoice_state", "invoice_issued", "instructor",
    )
    list_editable = ("status", "invoice_issued")
    list_filter = ("status", "invoice", "invoice_issued", "minutes", "occasion", "design")
    search_fields = (
        "code", "buyer_name", "buyer_email", "recipient", "invoice_name", "invoice_nip",
    )
    # Kod powstaje sam przy zapisie (generator, „Dodaj voucher”); ręcznie się go nie wpisuje.
    readonly_fields = ("code", "sent", "reminded", "order_link")
    actions = ["activate", "print_vouchers", "email_vouchers"]

    @admin.display(description=_("invoice"), ordering="invoice")
    def invoice_state(self, obj):
        return "tak" if obj.invoice else "bez faktury"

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

    def get_search_results(self, request, queryset, search_term):
        """Kod przepisany z kartki (z myślnikiem, małymi literami) znajduje voucher."""
        found, duplicates = super().get_search_results(request, queryset, search_term)
        if code := normalize_code(search_term):
            found |= queryset.filter(code__contains=code)
        return found, duplicates

    def get_list_filter(self, request):
        f = self.list_filter
        return (*f, "instructor") if request.user.is_superuser else f

    def get_readonly_fields(self, request, obj=None):
        ro = self.readonly_fields
        return ro if request.user.is_superuser else (*ro, "instructor")

    def formfield_for_dbfield(self, db_field, request, **kwargs):
        """Fakturę odhacza właściciel, na liście i w formularzu: inaczej zniknęłaby z wykazu."""
        if db_field.name == "wishes":  # kilka linii: zwykłe pole by je skleiło
            kwargs |= {"form_class": WishesField, "widget": widgets.AdminTextareaWidget}
        field = super().formfield_for_dbfield(db_field, request, **kwargs)
        if db_field.name in CARD_FIELDS:
            field.show_hidden_initial = True  # stan z otwarcia ekranu, patrz `save_model`
        if db_field.name == "invoice_issued" and not request.user.is_superuser:
            field.disabled = True
        return field

    def get_urls(self):
        view = self.admin_site.admin_view
        return [
            path("invoices/", view(partial(invoices_view, self)), name="www_voucher_invoices"),
            path("generate/", view(self.generate_view), name="www_voucher_generate"),
            path("check/", view(self.check_view), name="www_voucher_check"),
            path("mail/", view(self.mail_view), name="www_voucher_mail"),
            path("print/", view(self.print_view), name="www_voucher_print"),
        ] + super().get_urls()

    def generate_view(self, request):
        if not self.has_add_permission(request):
            raise PermissionDenied
        form = VoucherBatchForm(request.POST or None, initial={"minutes": 15})
        # Na start karta ze sklepu, a bez niej klasyczny wzór: pierwsza wbudowana jest dla dziecka.
        form.initial["design"] = next(
            (key for key, (_name, look) in form.picks.items()
             if look["own_card"] and look["own_card"].for_sale
             and fits(look, Voucher.Occasion.ANY)), Voucher.Design.F)
        if form.is_valid():
            skip, shop = ("count", "active"), VoucherShop.load()
            data = {f: form.cleaned_data[f] for f in form.Meta.fields if f not in skip}
            data["own_card"], data["instructor"] = form.instance.own_card, request.user
            data["price"] = shop.price(data["minutes"], data["invoice"])
            active = form.cleaned_data["active"]
            if not active:
                data["status"] = Voucher.Status.UNPAID
            with transaction.atomic():
                batch = [Voucher.objects.create(**data) for _ in range(form.cleaned_data["count"])]
            ids = [v.pk for v in batch]
            # Nieaktywne: jeden mail z danymi do przelewu na sumę, gdy znane jest konto.
            if (data["buyer_email"] and (active or shop.payee)
                    and self.has_change_permission(request)):
                return mail_redirect(ids)
            if not active:
                self.unpaid_message(request, batch, shop)
            return redirect(f"{reverse('admin:www_voucher_print')}?ids={','.join(map(str, ids))}")
        looks = [(radio, form.picks[radio.data["value"]][1]) for radio in form["design"]]
        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "form": form, "title": _("Generate vouchers"),
            "own": [(r, look["own_card"].sample) for r, look in looks if look["own_card"]],
            "builtin": [r for r, look in looks if not look["own_card"]],
            "fixed_minutes": Voucher.FIXED_MINUTES,
            **cards(form, dict(form.fields["occasion"].choices), code="XXXXXXXX",
                    valid_until=default_valid_until()),
        }
        return TemplateResponse(request, "admin/www/voucher/generate.html", context)

    def unpaid_message(self, request, batch, shop):
        """Nieaktywne, których dane do przelewu nie pójdą mailem: co zrobić dalej."""
        v = batch[0]
        if len(batch) > 1 and shop.payee:
            self.message_user(request, f"Vouchery nr {sklep.numbers(batch)} są nieaktywne (razem "
                              f"{number_format(sklep.total(batch))} zł). Link z danymi do jednego "
                              f"przelewu przekaż kupującemu: {order_url(*batch)}", messages.SUCCESS)
        elif len(batch) > 1:
            self.message_user(request, _(
                "Vouchers %(ids)s are inactive (%(total)s zł in total). Nothing was "
                "e-mailed: settle with the buyer yourself, then select them on the list "
                "and activate them."
            ) % {"ids": ", ".join(str(b.pk) for b in batch), "total": v.price * len(batch)},
                messages.SUCCESS)
        elif not shop.payee:
            # Voucher i tak powstaje; mail bez numeru konta tylko by zmylił kupującego.
            self.message_user(request, _(
                "Voucher %(v)s is inactive, but nothing was e-mailed: the voucher shop has no "
                "seller with transfer details. Once an admin sets one, this link shows them: "
                "%(url)s") % {"v": v.pk, "url": order_url(v)}, messages.WARNING)
        else:
            # Bez e-maila link do strony z danymi do przelewu przekazuje się samemu (jest też
            # w formularzu vouchera).
            self.message_user(request, _("Voucher %(v)s is inactive. Send the buyer the "
                                         "transfer details yourself: %(url)s")
                              % {"v": v.pk, "url": order_url(v)}, messages.SUCCESS)

    # Przy umawianiu i po locie: stan → co można kliknąć.
    CHECK_MOVES = {
        Voucher.Status.ACTIVE: (Voucher.Status.BOOKED, Voucher.Status.USED),
        # Umówiony na umówiony to zapis albo zmiana terminu lotu.
        Voucher.Status.BOOKED: (Voucher.Status.BOOKED, Voucher.Status.USED),
    }

    def check_view(self, request):
        """„Sprawdź voucher”: kod z kartki → stan. Cudzy voucher pokazuje instruktorowi sam stan."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        typed = (request.POST or request.GET).get("code", "").strip()
        found = Voucher.objects.filter(code=normalize_code(typed)).first()
        mine = bool(found) and self.get_queryset(request).filter(pk=found.pk).exists()
        # Po terminie nic do kliknięcia: najpierw trzeba przedłużyć datę w danych vouchera.
        can = mine and not found.expired and self.has_change_permission(request, found)
        moves = self.CHECK_MOVES.get(found.status, ()) if can else ()
        move, booked = request.POST.get("status"), Voucher.Status.BOOKED
        # Umówienie lotu i poprawka terminu już umówionego idą z polami lotu.
        flight = FlightForm(request.POST if move == booked else None, instance=found) \
            if booked in moves else None
        if request.method == "POST" and not (flight and flight.is_bound and not flight.is_valid()):
            # Ruch spoza listy (cudzy voucher, drugie kliknięcie) nic nie zmienia: widać stan.
            if move in moves:
                found.status, fields = move, ["status"]
                if move == booked:
                    for name, value in flight.cleaned_data.items():
                        setattr(found, name, value)
                    fields += flight.changed_data
                found.save(update_fields=fields)
                self.log_change(request, found, [{"changed": {"fields": fields}}])
            return redirect(f"{reverse('admin:www_voucher_check')}?{urlencode({'code': typed})}")
        return TemplateResponse(request, "admin/www/voucher/check.html", {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "title": _("Check a voucher"),
            "typed": typed, "voucher": found, "mine": mine,
            "moves": [(s.value, s.label) for s in moves], "flight": flight,
        })

    def print_view(self, request):
        """A4 do druku w domu: przeglądarka drukuje albo zapisuje PDF (serwer nie robi PDF-ów)."""
        if not self.has_view_permission(request):
            raise PermissionDenied
        # Nieopłacony też: wydruk przekazuje się zwykle po wpłacie, ale to decyzja wystawiającego.
        vouchers = list(self.get_queryset(request).filter(pk__in=url_ids(request)).order_by("pk"))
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
        # Ręcznie z „nieaktywny” na „aktywny” (też na liście) to ta sama aktywacja, co akcja
        # „Aktywuj”: voucher idzie mailem. Każdy inny stan zostaje taki, jaki wybrano.
        unpaid = change and form.initial.get("status") == Voucher.Status.UNPAID
        activated = unpaid and obj.status == Voucher.Status.ACTIVE
        if activated:
            obj.status = Voucher.Status.UNPAID
        elif unpaid and obj.status in (Voucher.Status.BOOKED, Voucher.Status.USED):
            obj.sold = timezone.localdate()  # rozliczony dopiero przy locie: data wpłaty
        # Faktura dopisana albo zdjęta przed wpłatą zmienia kwotę; po wpłacie `price` to wpłata.
        if unpaid and "invoice" in form.changed_data and "price" not in form.changed_data:
            obj.price = VoucherShop.load().price(obj.minutes, obj.invoice)
        if not change and not obj.instructor:
            obj.instructor = request.user
        # Kupujący mógł zmienić kartę, gdy ten ekran był otwarty: pola nieruszone tu zostają jego.
        for name in CARD_FIELDS.intersection(form.fields).difference(form.changed_data):
            if change and name != "design":  # wzorem zajmuje się DesignMixin
                setattr(obj, name, form.initial[name])
        super().save_model(request, obj, form, change)
        if activated:
            self.activate(request, Voucher.objects.filter(pk=obj.pk))

    @admin.action(description=_("Activate and e-mail to the buyer"), permissions=["change"])
    def activate(self, request, queryset):
        """Po rozliczeniu (gotówka, przelew albo BLIK) voucher działa, a mail z nim czeka na
        ekranie z treścią i adresem."""
        ids = list(queryset.filter(status=Voucher.Status.UNPAID).values_list("pk", flat=True))
        if not ids:
            self.message_user(request, _("None of the selected vouchers is inactive."),
                              messages.WARNING)
            return
        Voucher.activate(Voucher.objects.filter(pk__in=ids))
        self.compose(request, Voucher.objects.filter(pk__in=ids))

    def settle(self, request, voucher, undo=False):
        """Jedno kliknięcie na ekranie „Dziś”: aktywacja albo jej cofnięcie, bez maila. Zwraca
        False, gdy stan zdążył się zmienić (drugie kliknięcie, umówiony lot)."""
        if not self.has_change_permission(request, voucher):
            raise PermissionDenied
        change = Voucher.undo_activation if undo else Voucher.activate
        done = bool(change(self.get_queryset(request).filter(pk=voucher.pk)))
        if done:
            self.log_change(request, voucher, "Cofnięta aktywacja." if undo else "Aktywowany.")
        return done

    @admin.action(description=_("Print selected vouchers"))
    def print_vouchers(self, request, queryset):
        ids = ",".join(str(pk) for pk in queryset.values_list("pk", flat=True))
        return redirect(f"{reverse('admin:www_voucher_print')}?ids={ids}")

    @admin.action(description=_("E-mail selected vouchers to the buyer"), permissions=["change"])
    def email_vouchers(self, request, queryset):
        self.compose(request, queryset)

    def sendable(self, request, queryset):
        """Vouchery, które można wysłać; o pominiętych mówi komunikat."""
        # Wykorzystany albo anulowany ma link do druku 404: takich nie wysyłamy.
        # Nieopłacony dostaje dane do przelewu, o ile są i jest co zapłacić.
        priced = {"price__gt": 0} if VoucherShop.load().payee else {"pk": None}
        live = queryset.filter(
            models.Q(status__in=[Voucher.Status.ACTIVE, Voucher.Status.BOOKED])
            | models.Q(status=Voucher.Status.UNPAID, **priced)
        ).exclude(buyer_email="").order_by("pk")
        skipped = queryset.exclude(pk__in=live.values("pk"))
        if skipped.exists():
            self.message_user(request, _("Not sent (no buyer e-mail, used or cancelled): %(codes)s")
                              % {"codes": ", ".join(map(str, skipped))}, messages.WARNING)
        return live

    def compose(self, request, queryset):
        """Zamiast od razu wysłać: po zapisie otworzy się ekran z mailem (`mail_view`)."""
        ids = [v.pk for v in self.sendable(request, queryset)]
        request.mail_ids = getattr(request, "mail_ids", []) + ids

    def changelist_view(self, request, extra_context=None):
        response = super().changelist_view(request, extra_context)
        return mail_redirect(getattr(request, "mail_ids", None)) or response

    def changeform_view(self, request, *args, **kwargs):
        response = super().changeform_view(request, *args, **kwargs)
        return mail_redirect(getattr(request, "mail_ids", None)) or response

    def deliver(self, request, group, subject, body):
        """Jeden mail z komunikatem, co się stało; błąd poczty nie zatrzymuje pozostałych."""
        email = group[0].buyer_email
        if not settings.EMAIL_HOST:
            self.message_user(request, _("E-mail is not configured on the server (EMAIL_HOST)."),
                              messages.ERROR)
            return False
        try:
            if group[0].status == Voucher.Status.UNPAID:
                EmailMessage(subject, body, to=[email]).send()
            else:
                voucher_mail(group, subject, body).send()
        except (OSError, smtplib.SMTPException, ValueError) as e:
            self.message_user(request, _("Sending to %(email)s failed: %(error)s")
                              % {"email": email, "error": e}, messages.ERROR)
            return False
        if group[0].status != Voucher.Status.UNPAID:  # „wysłany” to mail z voucherem
            Voucher.objects.filter(pk__in=[v.pk for v in group]).update(sent=timezone.now())
        self.message_user(request, _("E-mails sent to: %(emails)s") % {"emails": email},
                          messages.SUCCESS)
        return True

    def mail_view(self, request):
        """Mail do kupującego przed wysłaniem: treść do poprawienia i podgląd voucherów. Kilku
        kupujących to kilka ekranów z rzędu, reszta czeka w adresie."""
        if not self.has_change_permission(request):
            raise PermissionDenied
        shop = VoucherShop.load()
        waiting = self.get_queryset(request).filter(pk__in=url_ids(request)).exclude(
            buyer_email="").exclude(status__in=[Voucher.Status.USED, Voucher.Status.CANCELLED])
        if not shop.payee:  # bez numeru konta nie ma czego wysłać w danych do przelewu
            waiting = waiting.exclude(status=Voucher.Status.UNPAID)
        waiting = list(waiting.order_by("pk"))
        back = "start" if "dzis" in request.GET else "admin:www_voucher_changelist"
        if not waiting:
            return redirect(back)
        first = waiting[0]
        unpaid = first.status == Voucher.Status.UNPAID
        group = [v for v in waiting if v.buyer_email == first.buyer_email
                 and (v.status == Voucher.Status.UNPAID) == unpaid]
        if unpaid:
            subject, url = order_subject(*group), order_url(*group)
            # Podpis linku ma w sobie czas i zmienia się co sekundę; numery przed nim są stałe.
            links = {url: url.rsplit(":", 2)[0]}
        else:
            subject = VOUCHER_SUBJECT
            links = {f"{settings.SITE_URL}/v/{v.code}/druk/": f"/v/{v.code}" for v in group}
        # Co było na ekranie: inny kupujący, inny stan albo już wysłane, to treść od nowa.
        shown = ",".join(f"{v.pk}:{v.status}:{v.sent}:{v.recipient}" for v in group)
        missing, changed = [], request.method == "POST" and request.POST.get("shown") != shown
        if changed:
            self.message_user(request, _("Nothing was sent now: the voucher has changed or this "
                                         "e-mail has already gone out. Check the text again."),
                              messages.WARNING)
        if request.method == "POST" and not changed:
            body = request.POST.get("body", "").replace("\r\n", "\n")
            if done := "skip" in request.POST:
                self.message_user(request, _("Saved, nothing was e-mailed."), messages.SUCCESS)
            else:
                if "anyway" not in request.POST:
                    missing = [url for url, part in links.items() if part not in body]
                done = not missing and self.deliver(request, group, subject, body)
            if first.status == Voucher.Status.UNPAID and not missing and (
                    "skip" in request.POST or not done):
                self.unpaid_message(request, group, shop)  # link do przekazania samemu
            if done:
                rest = [v.pk for v in waiting if v not in group]
                return mail_redirect(rest) or redirect(back)
        elif first.status == Voucher.Status.UNPAID:
            body = order_text(group, shop)
        else:
            body = voucher_text(group, shop)
        return TemplateResponse(request, "admin/www/voucher/mail.html", {
            **self.admin_site.each_context(request),
            "opts": self.model._meta, "title": _("Check the e-mail and send"),
            "email": first.buyer_email, "vouchers": group, "subject": subject, "body": body,
            "missing": missing, "shown": shown,
        })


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
        label=_("designs on the site"), choices=DESIGNS, required=False,
        widget=forms.CheckboxSelectMultiple,
        help_text=_("Cards from the panel go on sale on their own screen, “Voucher cards”."),
    )


@admin.register(VoucherShop)
class VoucherShopAdmin(SingleRowAdmin):
    form = VoucherShopForm
    # Pole → znaczniki, bez których mail nie prowadzi do zapłaty albo do vouchera, i pozostałe.
    MARKS = {"order_mail": (("przelew", "link"), ("minuty", "dla", "faktura")),
             "voucher_mail": (("vouchery",), ("jest voucher", "osoby")),
             "reminder_mail": (("link",), ("kod", "data", "minuty"))}
    formfield_overrides = {models.TextField: {"widget": widgets.AdminTextareaWidget(
        attrs={"style": "height: 50vh"})}}

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        for field, (needed, other) in self.MARKS.items():
            used = set(re.findall(r"\{([^{}\n]+)\}", getattr(obj, field)))
            label = obj._meta.get_field(field).verbose_name
            for name in needed:
                if name not in used:
                    self.message_user(request, _("“%(mail)s” is missing {%(name)s}, the e-mail "
                                                 "will go out without it.")
                                      % {"mail": label, "name": name}, messages.WARNING)
            for name in sorted(used.difference(needed, other)):
                self.message_user(request, _("“%(mail)s”: {%(name)s} is not filled in, the buyer "
                                             "will see it as it is.")
                                  % {"mail": label, "name": name}, messages.WARNING)


@admin.register(Payee)
class PayeeAdmin(admin.ModelAdmin):
    """Dane do przelewu: wpisuje je admin, płatności idą na dane sprzedawcy ze sklepu."""

    list_display = ("user", "account_name", "account_number", "blik_phone")

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser  # nadane ręcznie prawo nie wystarczy: to konto na wpłaty

    has_add_permission = has_change_permission = has_delete_permission = has_view_permission
