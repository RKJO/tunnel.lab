"""Zakup vouchera na stronie: zamówienie → dane do przelewu → admin aktywuje (admin.py)."""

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
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .models import Voucher, VoucherShop

log = logging.getLogger(__name__)
SALT = "voucher-order"
# Zamówienie wysyła maile pod wpisany adres: limit na IP, żeby formularz nie służył do spamu.
ORDER_LIMIT, ORDER_WINDOW = 5, 60 * 60
PAIR = Voucher.Occasion.PAIR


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
            (v, label) for v, label in Voucher.Design.choices if v in shop.designs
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


def mail(subject, body, to):
    """Błąd poczty nie psuje zamówienia: strona zamówienia ma te same dane do przelewu."""
    try:
        EmailMessage(subject, body, to=[to]).send()
    except (OSError, smtplib.SMTPException, ValueError):
        log.exception("Voucher order mail to %s failed", to)


def order_path(voucher):
    # Strona zamówienia jest na made4.pl; generator w adminie działa na app.made4.pl.
    token = signing.dumps(voucher.pk, salt=SALT)
    return reverse("www:voucher_order", args=[token], urlconf="config.urls_site")


def order_url(voucher):
    return settings.SITE_URL + order_path(voucher)


def due(voucher, shop):
    return voucher.sold + timedelta(days=shop.pay_days)


def fill(text, values):
    """Treść maila z admina: „{nazwa}” → wartość. Jedno przejście, więc klamra wpisana przez
    kupującego zostaje zwykłym tekstem."""
    text = re.sub(r"\{([^{}\n]+)\}", lambda m: values.get(m[1], m[0]), text.replace("\r\n", "\n"))
    return re.sub(r"[ \t]+$", "", text, flags=re.MULTILINE)


def order_subject(voucher):
    return f"Zamówienie vouchera Made4 nr {voucher.pk}: dane do przelewu"


def order_text(voucher, shop):
    """Mail z danymi do przelewu: treść z „Sklepu z voucherami”, dane wstawiają się same."""
    v, invoice = voucher, ""
    if v.invoice:
        nip = f", NIP {v.invoice_nip}" if v.invoice_nip else ""
        invoice = f"Fakturę wystawię na: {v.invoice_name}, {v.invoice_address}{nip}."
    return fill(shop.order_mail, {
        "przelew": render_to_string("www/email/_przelew.txt", {
            "v": v, "payee": shop.payee, "title": title(v), "due": due(v, shop),
        }),
        "link": order_url(v),
        "minuty": v.time_text,
        "dla": f", dla: {v.recipient}" if v.recipient else "",
        "faktura": invoice,
    })


def voucher_text(vouchers, shop):
    """Mail z voucherami jednego kupującego: kody, minuty, daty i linki do druku."""
    n, pairs = len(vouchers), sum(v.for_two for v in vouchers)
    one, two = "jedna osoba i jeden lot", "dwie osoby, każda po 10 minut lotu"
    people = two if pairs == n else f"{one} (dla dwojga: {two})" if pairs else one
    return fill(shop.voucher_mail, {
        "vouchery": render_to_string(
            "www/email/_vouchery.txt", {"vouchers": vouchers, "site": settings.SITE_URL}
        ).rstrip(),
        "jest voucher": "jest voucher" if n == 1 else f"są vouchery ({n} szt.)",
        "osoby": people,
    })


# Bez tokenu CSRF, jak formularz zgłoszeń (api.inquiries): token to ciasteczko, a strona obiecuje,
# że ciasteczek nie używa. Przed nadużyciem chronią limit na IP i pułapka; zamówienie nic nie
# kosztuje, dopóki nikt nie zapłaci.
@csrf_exempt
def buy(request):
    shop = VoucherShop.load()
    # Wyłączony sklep widzi tylko zalogowany admin: podgląd przed włączeniem sprzedaży.
    # Sprzedaje tylko włączony sklep ze sprzedawcą, który ma dane do przelewu.
    selling = shop.enabled and shop.payee is not None
    if not (selling or request.user.is_staff):
        raise Http404
    prices = shop.prices()
    first = next((d for d in Voucher.Design.values if d in shop.designs), None)
    initial = {"minutes": next(iter(prices), None), "design": first}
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
        pair = data["minutes"] == Voucher.FIXED_MINUTES[PAIR]
        v = Voucher.objects.create(
            occasion=PAIR if pair else Voucher.Occasion.ANY,
            status=Voucher.Status.UNPAID, minutes=data["minutes"], design=data["design"],
            recipient=data["recipient"], buyer_email=data["buyer_email"], invoice=True,
            buyer_name=data["invoice_name"],
            invoice_name=data["invoice_name"], invoice_address=data["invoice_address"],
            invoice_nip=data["invoice_nip"],
            price=prices[data["minutes"]], note="Zamówienie ze strony",
            instructor=shop.seller, ordered_online=True,
        )
        mail(order_subject(v), order_text(v, shop), v.buyer_email)
        mail(f"Nowe zamówienie vouchera nr {v.pk} ({v.price} zł)",
             render_to_string("www/email/zamowienie_admin.txt", {
                 "v": v, "title": title(v), "due": due(v, shop),
                 "admin": settings.SITE_URL + reverse("admin:www_voucher_change", args=[v.pk]),
             }), settings.VOUCHER_ORDERS_EMAIL)
        return redirect(order_path(v))
    return render(request, "www/voucher_kup.html", {
        "form": form, "shop": shop, "payee": shop.payee, "pair": Voucher.FIXED_MINUTES[PAIR],
        "options": list(zip(form["minutes"], prices.values(), strict=True)),
    })


def order(request, token):
    """Strona po zamówieniu (link też w mailu): dane do przelewu, po wpłacie potwierdzenie."""
    try:
        pk = signing.loads(token, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    v = get_object_or_404(Voucher, pk=pk)
    shop = VoucherShop.load()
    return render(request, "www/voucher_zamowienie.html", {
        "v": v, "payee": shop.payee, "title": title(v),
        # Voucher dodany ręcznie może nie mieć ceny.
        "qr": shop.payee and v.price and transfer_qr(v, shop.payee),
        "due": due(v, shop),
    })
