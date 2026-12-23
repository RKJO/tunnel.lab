"""Zakup vouchera na stronie: zamówienie → dane do przelewu → admin aktywuje (admin.py)."""

import json
import logging
import re
import smtplib
import unicodedata
from datetime import timedelta

from django import forms
from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import EmailMessage, EmailMultiAlternatives
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.template.loader import render_to_string
from django.templatetags.static import static
from django.urls import reverse
from django.utils.html import escape
from django.utils.safestring import mark_safe
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .models import NEW_CARDS, Voucher, VoucherShop

log = logging.getLogger(__name__)
SALT = "voucher-order"
# Zamówienie wysyła maile pod wpisany adres: limit na IP, żeby formularz nie służył do spamu.
ORDER_LIMIT, ORDER_WINDOW = 5, 60 * 60
ANY, PAIR = Voucher.Occasion.ANY, Voucher.Occasion.PAIR


class WishesField(forms.CharField):
    """Enter przychodzi z formularza jako dwa znaki; na karcie i w limicie liczy się jako jeden."""

    def to_python(self, value):
        text = re.sub(r"\s*\n\s*", "\n", super().to_python(value))
        if text.count("\n") > 4:
            raise forms.ValidationError("Na karcie mieści się najwyżej 5 linii życzeń.")
        return text


class CardForm(forms.Form):
    """To, co widać na karcie i co podgląd (podglad.js) pokazuje na żywo."""

    design = forms.ChoiceField(widget=forms.RadioSelect)
    recipient = forms.CharField(max_length=120, required=False)
    wishes = WishesField(max_length=200, required=False)

    def __init__(self, designs, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Nowe karty pierwsze: tylko one drukują imię i życzenia.
        order = sorted(Voucher.Design.choices, key=lambda d: d[0] not in NEW_CARDS)
        self.fields["design"].choices = [d for d in order if d[0] in designs]


class OrderForm(CardForm):
    occasion = forms.ChoiceField(choices=Voucher.Occasion.choices, widget=forms.RadioSelect)
    minutes = forms.TypedChoiceField(coerce=int, widget=forms.RadioSelect)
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

    def clean(self):
        """Czas pasuje do okazji. Skrypt pilnuje tego sam, więc to dla strony bez JavaScriptu."""
        data = super().clean()
        occasion, minutes = data.get("occasion"), data.get("minutes")
        if occasion == ANY and minutes == Voucher.FIXED_MINUTES[PAIR]:
            data["occasion"] = occasion = PAIR  # kafel „20 min” mówi, że jest dla dwojga
        fixed = Voucher.FIXED_MINUTES.get(occasion)
        if minutes and fixed and minutes != fixed:
            self.add_error("minutes", f"Ta okazja ma {fixed} minut. Wybierz {fixed} min.")
        elif not fixed and minutes == Voucher.FIXED_MINUTES[PAIR]:
            self.add_error("minutes", "20 minut to lot dla dwojga: wybierz tę okazję.")
        return data

    def __init__(self, shop, *args, **kwargs):
        super().__init__(shop.designs, *args, **kwargs)
        self.fields["minutes"].choices = [(m, m) for m in shop.prices()]


def cards(form, occasions, **fields):
    """Podgląd z szablonu druku: karta z danymi formularza i po pustej na każdy wzór z okazją."""
    def card(design, occasion, **extra):
        minutes = Voucher.FIXED_MINUTES.get(occasion) or int(chosen("minutes", (10, 15, "15")))
        return Voucher(**{"minutes": minutes, "code": "", "design": design, "occasion": occasion,
                          **fields, **extra})

    def chosen(name, options):
        value = form[name].value() if name in form.fields else None
        return value if value in options else next(iter(options), None)

    designs = [d for d, _ in form.fields["design"].choices]
    shown = card(chosen("design", designs) or NEW_CARDS[0], chosen("occasion", occasions),
                 recipient=form["recipient"].value() or "", wishes=form["wishes"].value() or "")
    return {"shown": shown, "cards": [card(d, o) for d in designs for o in occasions]}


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
            "www/email/_vouchery.txt",
            {"vouchers": [(v, order_url(v)) for v in vouchers], "site": settings.SITE_URL}
        ).rstrip(),
        "jest voucher": "jest voucher" if n == 1 else f"są vouchery ({n} szt.)",
        "osoby": people,
    })


def voucher_mail(vouchers, subject, body):
    """Mail z voucherami: treść z ekranu wysyłki, a w wersji HTML nad nią karty. Imię, życzenia
    i kod są tekstem, więc przy wyłączonych obrazach nic nie ginie. Starsze wzory są bez obrazu:
    ich miniatury mają przykładowy kod i datę."""
    site = f"{settings.SITE_URL}{static('www/voucher/mail/')}"

    def picture(v):
        return v.design if v.kid_card else f"{v.occasion}{'-tor' * (v.design == 'tor')}"

    # Klikalne są tylko adresy naszej strony, nie to, co wpisał kupujący.
    link = rf"{re.escape(escape(settings.SITE_URL))}/(?:[\w/:.-]*[\w/-])?"
    message = EmailMultiAlternatives(subject, body, to=[vouchers[0].buyer_email])
    message.attach_alternative(render_to_string("www/email/voucher.html", {
        "cards": [(v, v.new_card and f"{site}{picture(v)}.jpg") for v in vouchers],
        "body": mark_safe(re.sub(link, r'<a href="\g<0>">\g<0></a>', escape(body))
                          .replace("\n", "<br>")),
    }), "text/html")
    return message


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
    initial = {"minutes": next(iter(prices)), "occasion": ANY}
    # Przy wyłączonej sprzedaży to tylko podgląd: formularz nic nie zamawia.
    data = request.POST if selling and request.method == "POST" else None
    form = OrderForm(shop, data, initial=initial)
    form.initial["design"] = next((d for d, _ in form.fields["design"].choices), None)
    key = f"voucher-order:{client_ip(request)}"
    if form.is_valid() and cache.get(key, 0) >= ORDER_LIMIT:
        form.add_error(None, "Za dużo zamówień z tego adresu. Spróbuj za godzinę albo napisz.")
    elif form.is_valid() and not form.cleaned_data["website"]:
        cache.set(key, cache.get(key, 0) + 1, ORDER_WINDOW)
        Voucher.purge_unpaid()  # przy okazji zapisu, jak zgłoszenia; poza tym przy wdrożeniu
        data = form.cleaned_data
        v = Voucher.objects.create(
            occasion=data["occasion"], wishes=data["wishes"],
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
        "fixed": json.dumps(Voucher.FIXED_MINUTES), **cards(form, Voucher.Occasion.values),
        "options": list(zip(form["minutes"], prices.values(), strict=True)),
    })


def save_card(voucher, data):
    """Warunek na stan jest w zapisie: lot umówiony w tej samej chwili zamyka zmiany."""
    fields = {"design": data["design"], "wishes": data["wishes"]}
    # Puste imię to „na okaziciela”. Zaznaczone w adminie zostaje, razem z imieniem pod spodem.
    if data["recipient"] or not voucher.bearer:
        fields |= {"recipient": data["recipient"], "bearer": False}
    active = Voucher.objects.filter(pk=voucher.pk, status=Voucher.Status.ACTIVE)
    return active.update(**fields)


@csrf_exempt  # jak `buy`; bez podpisanego adresu nie da się nic zmienić
@never_cache
def order(request, token):
    """Strona kupującego (link w mailach): dane do przelewu, a po wpłacie karta do poprawienia
    i wydruku, dopóki lot nie jest umówiony. Na voucherze i pod kodem QR tego adresu nie ma."""
    try:
        pk = signing.loads(token, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    v = get_object_or_404(Voucher, pk=pk)
    shop, card = VoucherShop.load(), {}
    if v.status == Voucher.Status.ACTIVE:
        form = CardForm({*shop.designs, v.design}, request.POST or None, initial={
            "design": v.design, "recipient": "" if v.bearer else v.recipient, "wishes": v.wishes,
        })
        if form.is_valid():
            if not save_card(v, form.cleaned_data):
                return redirect(request.path)  # strona powie, że lot jest już umówiony
            if "print" in request.POST:
                return redirect("www:voucher_print", code=v.code)
            return redirect(f"{request.path}?zapisane=1")
        card = {"form": form, "saved": "zapisane" in request.GET, **cards(
            form, [v.occasion], minutes=v.minutes, code=v.code, valid_until=v.valid_until)}
    page = render(request, "www/voucher_zamowienie.html", {
        **card, "v": v, "payee": shop.payee, "title": title(v),
        # Voucher dodany ręcznie może nie mieć ceny.
        "qr": shop.payee and v.price and transfer_qr(v, shop.payee),
        "due": due(v, shop),
    })
    page["Referrer-Policy"] = "no-referrer"  # adres jest kluczem: nie idzie na następną stronę
    return page
