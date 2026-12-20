"""Zakup vouchera na stronie: zamówienie → dane do przelewu → admin oznacza opłacony (admin.py)."""

import logging
import re
import smtplib
import unicodedata
from datetime import timedelta

from django import forms
from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import EmailMessage
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .models import Voucher, VoucherShop, months_later, payee_of

log = logging.getLogger(__name__)
SALT = "voucher-order"
# Zamówienie wysyła maile pod wpisany adres: limit na IP, żeby formularz nie służył do spamu.
ORDER_LIMIT, ORDER_WINDOW = 5, 60 * 60
FESTIVE = {Voucher.Design.BOMBKA, Voucher.Design.WSTAZKA, Voucher.Design.CHOINKA}


class OrderForm(forms.Form):
    minutes = forms.TypedChoiceField(coerce=int, widget=forms.RadioSelect)
    design = forms.ChoiceField(widget=forms.RadioSelect)
    recipient = forms.CharField(max_length=120, required=False)
    buyer_email = forms.EmailField()
    # W sklepie zawsze faktura (osoba prywatna: imię, nazwisko i adres; firma także NIP).
    invoice_name = forms.CharField(max_length=200)
    invoice_address = forms.CharField(max_length=300)
    invoice_nip = forms.CharField(max_length=13, required=False)
    terms = forms.BooleanField()
    # Pułapka na boty: pole ukryte w CSS; człowiek go nie widzi, więc zostaje puste.
    website = forms.CharField(required=False)

    def clean_invoice_nip(self):
        nip = re.sub(r"[\s-]", "", self.cleaned_data["invoice_nip"])
        if nip and not re.fullmatch(r"\d{10}", nip):
            raise forms.ValidationError("NIP ma 10 cyfr.")
        return nip

    def __init__(self, shop, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["minutes"].choices = [(m, m) for m in shop.prices()]
        self.fields["design"].choices = [
            (v, label) for v, label in Voucher.Design.choices if shop.festive or v not in FESTIVE
        ]


def transfer_qr(voucher, payee):
    """Kod QR przelewu w standardzie banków polskich: aplikacja banku wypełnia przelew sama."""
    # Bez polskich znaków: biblioteka QR w przeglądarce koduje bajty, nie UTF-8.
    # „ł” nie rozkłada się na literę i znak (NFKD), więc zamiana ręczna.
    name = payee.account_name.replace("ł", "l").replace("Ł", "L")
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return f"|PL|{payee.nrb}|{int(voucher.price * 100):06d}|{name[:20]}|{title(voucher)[:32]}|||"


def title(voucher):
    return f"Voucher Made4 nr {voucher.pk}"


def mail(subject, template, context, to):
    """Błąd poczty nie psuje zamówienia: strona zamówienia ma te same dane do przelewu."""
    try:
        EmailMessage(subject, render_to_string(template, context), to=[to]).send()
    except (OSError, smtplib.SMTPException, ValueError):
        log.exception("Voucher order mail to %s failed", to)
        return False
    return bool(settings.EMAIL_HOST)


def order_path(voucher):
    # Strona zamówienia jest na made4.pl; generator w adminie działa na app.made4.pl.
    token = signing.dumps(voucher.pk, salt=SALT)
    return reverse("www:voucher_order", args=[token], urlconf="config.urls_site")


def order_url(voucher):
    return settings.SITE_URL + order_path(voucher)


def send_order(voucher, shop):
    """Mail do kupującego z danymi do przelewu instruktora vouchera; zwraca kontekst maila."""
    context = {
        "v": voucher, "payee": payee_of(voucher.instructor), "title": title(voucher),
        "url": order_url(voucher),
        "due": voucher.sold + timedelta(days=shop.pay_days),
    }
    context["mailed"] = mail(f"Zamówienie vouchera Made4 nr {voucher.pk}: dane do przelewu",
                             "www/email/zamowienie.txt", context, voucher.buyer_email)
    return context


# Bez tokenu CSRF, jak formularz zgłoszeń (api.inquiries): token to ciasteczko, a strona obiecuje,
# że ciasteczek nie używa. Przed nadużyciem chronią limit na IP i pułapka; zamówienie nic nie
# kosztuje, dopóki nikt nie zapłaci.
@csrf_exempt
def buy(request):
    shop = VoucherShop.load()
    # Wyłączony sklep widzi tylko zalogowany admin: podgląd przed włączeniem sprzedaży.
    # Sprzedaje tylko włączony sklep ze sprzedawcą, który ma dane do przelewu.
    selling = shop.enabled and payee_of(shop.seller) is not None
    if not (selling or request.user.is_staff):
        raise Http404
    prices = shop.prices()
    initial = {"minutes": next(iter(prices), None), "design": Voucher.Design.F}
    # Przy wyłączonej sprzedaży to tylko podgląd: formularz nic nie zamawia.
    data = request.POST if selling and request.method == "POST" else None
    form = OrderForm(shop, data, initial=initial)
    key = f"voucher-order:{client_ip(request)}"
    if form.is_valid() and cache.get(key, 0) >= ORDER_LIMIT:
        form.add_error(None, "Za dużo zamówień z tego adresu. Spróbuj za godzinę albo napisz.")
    elif form.is_valid() and not form.cleaned_data["website"]:
        cache.set(key, cache.get(key, 0) + 1, ORDER_WINDOW)
        Voucher.purge_unpaid()  # przy okazji zapisu, jak zgłoszenia; poza tym przy wdrożeniu
        data = form.cleaned_data
        today = timezone.localdate()
        v = Voucher.objects.create(
            status=Voucher.Status.UNPAID, minutes=data["minutes"], design=data["design"],
            recipient=data["recipient"], buyer_email=data["buyer_email"], invoice=True,
            buyer_name=data["invoice_name"],
            invoice_name=data["invoice_name"], invoice_address=data["invoice_address"],
            invoice_nip=data["invoice_nip"],
            price=prices[data["minutes"]], sold=today,
            valid_until=months_later(today, 10), note="Zamówienie ze strony",
            instructor=shop.seller,
        )
        context = send_order(v, shop)
        mail(f"Nowe zamówienie vouchera nr {v.pk} ({v.price} zł)",
             "www/email/zamowienie_admin.txt",
             {**context, "admin": settings.SITE_URL + reverse("admin:www_voucher_change",
                                                               args=[v.pk])},
             settings.VOUCHER_ORDERS_EMAIL)
        return redirect(order_path(v))
    return render(request, "www/voucher_kup.html", {
        "form": form, "shop": shop, "payee": payee_of(shop.seller),
        "options": list(zip(form["minutes"], prices.values(), strict=True)),
    })


def order(request, token):
    """Strona po zamówieniu (link też w mailu): dane do przelewu, po wpłacie potwierdzenie."""
    try:
        pk = signing.loads(token, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    v = get_object_or_404(Voucher, pk=pk)
    shop, payee = VoucherShop.load(), payee_of(v.instructor)
    return render(request, "www/voucher_zamowienie.html", {
        "v": v, "payee": payee, "title": title(v), "qr": payee and transfer_qr(v, payee),
        "due": v.sold + timedelta(days=shop.pay_days),
    })
