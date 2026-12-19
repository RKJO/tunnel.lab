"""Zakup vouchera na stronie: zamówienie → dane do przelewu → admin oznacza opłacony (admin.py)."""

import logging
import smtplib
import unicodedata
from datetime import timedelta

from django import forms
from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import EmailMessage
from django.http import Http404
from django.shortcuts import redirect, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .models import Voucher, VoucherShop, months_later

log = logging.getLogger(__name__)
SALT = "voucher-order"
# Zamówienie wysyła maile pod wpisany adres: limit na IP, żeby formularz nie służył do spamu.
ORDER_LIMIT, ORDER_WINDOW = 5, 60 * 60
# Świąteczne wzory: te same co `Voucher.festive`.
FESTIVE = {d for d in Voucher.Design if Voucher(design=d).festive}


class OrderForm(forms.Form):
    minutes = forms.TypedChoiceField(coerce=int, widget=forms.RadioSelect)
    design = forms.ChoiceField(widget=forms.RadioSelect)
    recipient = forms.CharField(max_length=120, required=False)
    buyer_email = forms.EmailField()
    terms = forms.BooleanField()
    # Pułapka na boty: pole ukryte w CSS; człowiek go nie widzi, więc zostaje puste.
    website = forms.CharField(required=False)

    def __init__(self, shop, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["minutes"].choices = [(m, m) for m in shop.prices()]
        self.fields["design"].choices = [
            (v, label) for v, label in Voucher.Design.choices
            if v in shop.designs and (shop.festive or v not in FESTIVE)
        ]


def transfer_qr(vouchers, shop):
    """Kod QR przelewu w standardzie banków polskich: aplikacja banku wypełnia przelew sama.

    `vouchers`: jeden voucher albo kilka z jednego zamówienia (jeden przelew na sumę)."""
    vouchers = as_list(vouchers)
    # Bez polskich znaków: biblioteka QR w przeglądarce koduje bajty, nie UTF-8.
    # „ł” nie rozkłada się na literę i znak (NFKD), więc zamiana ręczna.
    name = shop.account_name.replace("ł", "l").replace("Ł", "L")
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    amount = sum(v.price for v in vouchers)
    return f"|PL|{shop.nrb}|{amount * 100:06d}|{name[:20]}|{title(vouchers)[:32]}|||"


def as_list(vouchers):
    return vouchers if isinstance(vouchers, list | tuple) else [vouchers]


def title(vouchers):
    vouchers = as_list(vouchers)
    nums = ", ".join(str(v.pk) for v in vouchers)
    return f"Voucher{'y' if len(vouchers) > 1 else ''} Made4 nr {nums}"


def order_url(vouchers):
    """Strona z danymi do przelewu i QR: podpisany numer (albo numery) zamówienia."""
    pks = [v.pk for v in as_list(vouchers)]
    token = signing.dumps(pks[0] if len(pks) == 1 else pks, salt=SALT)
    # Strona zamówienia jest na domenie strony; admin (np. studio) może mieć inny URLconf.
    return reverse("www:voucher_order", args=[token], urlconf="config.urls_site")


def mail(subject, template, context, to):
    """Błąd poczty nie psuje zamówienia: strona zamówienia ma te same dane do przelewu."""
    try:
        EmailMessage(subject, render_to_string(template, context), to=[to]).send()
    except (OSError, smtplib.SMTPException, ValueError):
        log.exception("Voucher order mail to %s failed", to)


# Bez tokenu CSRF, jak formularz zgłoszeń (api.inquiries): token to ciasteczko, a strona obiecuje,
# że ciasteczek nie używa. Przed nadużyciem chronią limit na IP i pułapka; zamówienie nic nie
# kosztuje, dopóki nikt nie zapłaci.
@csrf_exempt
def buy(request):
    shop = VoucherShop.load()
    # Wyłączony sklep widzi tylko zalogowany admin: podgląd przed włączeniem sprzedaży.
    if not (shop.enabled or request.user.is_staff):
        raise Http404
    prices = shop.prices()
    initial = {"minutes": next(iter(prices), None), "design": Voucher.Design.F}
    # Przy wyłączonej sprzedaży to tylko podgląd: formularz nic nie zamawia.
    form = OrderForm(shop, request.POST if shop.enabled else None, initial=initial)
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
            recipient=data["recipient"], personal=bool(data["recipient"]),
            buyer_email=data["buyer_email"],
            price=prices[data["minutes"]], sold=today,
            valid_until=months_later(today, 10), note="Zamówienie ze strony", ordered_online=True,
        )
        path = order_url(v)
        url = settings.SITE_URL + path
        context = {"v": v, "shop": shop, "title": title(v), "url": url,
                   "due": today + timedelta(days=shop.pay_days)}
        mail(f"Zamówienie vouchera Made4 nr {v.pk}: dane do przelewu",
             "www/email/zamowienie.txt", context, v.buyer_email)
        mail(f"Nowe zamówienie vouchera nr {v.pk} ({v.price} zł)",
             "www/email/zamowienie_admin.txt",
             {**context, "admin": settings.SITE_URL + reverse("admin:www_voucher_change",
                                                               args=[v.pk])},
             settings.VOUCHER_ORDERS_EMAIL)
        return redirect(path)
    return render(request, "www/voucher_kup.html", {
        "form": form, "shop": shop,
        "options": list(zip(form["minutes"], prices.values(), strict=True)),
    })


def order(request, token):
    """Strona po zamówieniu (link też w mailu): dane do przelewu, po wpłacie potwierdzenie."""
    try:
        pks = signing.loads(token, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    # Jeden numer (sklep) albo lista (kilka voucherów „do zapłaty” z generatora w adminie).
    pks = pks if isinstance(pks, list) else [pks]
    vouchers = list(Voucher.objects.filter(pk__in=pks).order_by("pk"))
    if not vouchers:
        raise Http404
    v = vouchers[0]
    shop = VoucherShop.load()
    return render(request, "www/voucher_zamowienie.html", {
        "v": v, "vouchers": vouchers, "total": sum(x.price or 0 for x in vouchers),
        "shop": shop, "title": title(vouchers), "qr": transfer_qr(vouchers, shop),
        "due": v.sold + timedelta(days=shop.pay_days),
    })
