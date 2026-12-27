"""Zakup vouchera na stronie: zamówienie → dane do przelewu → admin aktywuje (admin.py)."""

import json
import logging
import re
import smtplib
import unicodedata
from datetime import timedelta
from urllib.parse import urljoin

from django import forms
from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import EmailMessage, EmailMultiAlternatives
from django.http import Http404
from django.shortcuts import get_list_or_404, redirect, render
from django.template.loader import render_to_string
from django.templatetags.static import static
from django.urls import reverse
from django.utils.html import escape
from django.utils.safestring import mark_safe
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt

from accounts.views import client_ip

from .models import NEW_CARDS, Voucher, VoucherShop
from .wzory import WRONG_OCCASION, fits, shop_picks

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

    def __init__(self, picks, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.picks = picks
        self.fields["design"].choices = [(key, name) for key, (name, _) in picks.items()]
        self.initial.setdefault("design", next(iter(picks), None))

    @property
    def look(self):
        """Pola vouchera z wybranym wzorem."""
        return self.picks[self.cleaned_data["design"]][1]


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
        if occasion and data.get("design") and not fits(self.look, occasion):
            self.add_error("design", WRONG_OCCASION)
        return data

    def __init__(self, shop, *args, **kwargs):
        super().__init__(shop_picks(shop), *args, **kwargs)
        looks = [look for _, look in self.picks.values()]
        # Karta może być tylko na jedną okazję: okazja bez żadnej karty nie jest do wyboru.
        self.fields["occasion"].choices = [
            o for o in Voucher.Occasion.choices if any(fits(look, o[0]) for look in looks)
        ] or Voucher.Occasion.choices
        first = self.initial["occasion"] = self.fields["occasion"].choices[0][0]
        fitting = (key for key, (_, look) in self.picks.items() if fits(look, first))
        self.initial["design"] = next(fitting, None)
        self.fields["minutes"].choices = [(m, m) for m in shop.prices()]


def cards(form, occasions, **fields):
    """Podgląd z szablonu druku: karta z danymi formularza i po pustej na każdy wzór z okazją."""
    looks = {key: look for key, (_, look) in form.picks.items()}

    def card(look, occasion, **extra):
        minutes = Voucher.FIXED_MINUTES.get(occasion) or int(chosen("minutes", (10, 15, "15")))
        return Voucher(**{"minutes": minutes, "code": "", "occasion": occasion,
                          **look, **fields, **extra})

    def chosen(name, options):
        value = form[name].value() if name in form.fields else None
        return value if value in options else next(iter(options), None)

    shown = card(looks.get(chosen("design", looks), {"design": NEW_CARDS[0]}),
                 chosen("occasion", occasions),
                 recipient=form["recipient"].value() or "", wishes=form["wishes"].value() or "")
    own = [look["own_card"].credits for look in looks.values() if look["own_card"]]
    return {
        "shown": shown,
        "cards": [card(x, o) for x in looks.values() for o in occasions if fits(x, o)],
        "credits": "\n".join(dict.fromkeys(filter(None, own))),
    }


def transfer_qr(vouchers, payee):
    """Kod QR przelewu w standardzie banków polskich: aplikacja banku wypełnia przelew sama.
    Kwota ma w nim sześć cyfr, więc od 10 000 zł kodu nie ma: zostają dane do przepisania."""
    amount = int((total(vouchers) or 0) * 100)
    if not 0 < amount < 10**6:
        return ""
    # Bez polskich znaków: biblioteka QR w przeglądarce koduje bajty, nie UTF-8.
    # „ł” nie rozkłada się na literę i znak (NFKD), więc zamiana ręczna.
    name = payee.account_name.replace("ł", "l").replace("Ł", "L")
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return f"|PL|{payee.nrb}|{amount:06d}|{name[:20]}|{title(*vouchers)[:32]}|||"


def total(vouchers):
    """Suma do zapłaty. Voucher dodany ręcznie może nie mieć ceny: wtedy sumy nie ma."""
    return sum(v.price for v in vouchers) if all(v.price for v in vouchers) else None


def numbers(vouchers):
    """„12, 14-16”: kolejne numery to zakres, bo tytuł w kodzie QR ma najwyżej 32 znaki."""
    runs = []
    for pk in sorted(v.pk for v in vouchers):
        if runs and pk == runs[-1][-1] + 1:
            runs[-1] = [runs[-1][0], pk]
        else:
            runs.append([pk])
    return ", ".join("-".join(map(str, run)) for run in runs)


def title(*vouchers):
    """Tytuł przelewu za jeden voucher albo wspólnego za kilka."""
    if len(vouchers) == 1:
        return f"Voucher Made4 nr {vouchers[0].pk}"
    text = f"Vouchery Made4 nr {numbers(vouchers)}"
    first, rest = min(v.pk for v in vouchers), len(vouchers) - 1
    return text if len(text) <= 32 else f"Vouchery Made4 nr {first} + {rest}"


def mail(subject, body, to):
    """Błąd poczty nie psuje zamówienia: strona zamówienia ma te same dane do przelewu."""
    try:
        EmailMessage(subject, body, to=[to]).send()
    except (OSError, smtplib.SMTPException, ValueError):
        log.exception("Voucher order mail to %s failed", to)


def order_path(*vouchers):
    # Strona zamówienia jest na made4.pl; generator w adminie działa na app.made4.pl.
    # Kilka voucherów to lista numerów; jeden zostaje samą liczbą, jak w linkach już wysłanych.
    pks = [v.pk for v in vouchers]
    token = signing.dumps(pks if len(pks) > 1 else pks[0], salt=SALT)
    return reverse("www:voucher_order", args=[token], urlconf="config.urls_site")


def order_url(*vouchers):
    return settings.SITE_URL + order_path(*vouchers)


def due(voucher, shop):
    return voucher.sold + timedelta(days=shop.pay_days)


def fill(text, values):
    """Treść maila z admina: „{nazwa}” → wartość. Jedno przejście, więc klamra wpisana przez
    kupującego zostaje zwykłym tekstem."""
    text = re.sub(r"\{([^{}\n]+)\}", lambda m: values.get(m[1], m[0]), text.replace("\r\n", "\n"))
    return re.sub(r"[ \t]+$", "", text, flags=re.MULTILINE)


def order_subject(*vouchers):
    what = "voucherów" if len(vouchers) > 1 else "vouchera"
    return f"Zamówienie {what} Made4 nr {numbers(vouchers)}: dane do przelewu"


def order_text(vouchers, shop):
    """Mail z danymi do przelewu: treść z „Sklepu z voucherami”, dane wstawiają się same.
    Kilka voucherów jednego kupującego to jeden przelew na sumę."""
    v, many = vouchers[0], len(vouchers) > 1
    last = max(vouchers, key=lambda x: x.sold)
    minutes = Voucher(minutes=sum(x.minutes for x in vouchers))
    invoices = [f"{x.invoice_name}, {x.invoice_address}"
                + (f", NIP {x.invoice_nip}" if x.invoice_nip else "")
                for x in vouchers if x.invoice]
    return fill(shop.order_mail, {
        "przelew": render_to_string("www/email/_przelew.txt", {
            "vouchers": vouchers, "total": total(vouchers),
            "invoice": len(invoices) == len(vouchers),
            "payee": shop.payee, "title": title(*vouchers), "due": due(last, shop),
        }),
        "link": order_url(*vouchers),
        "minuty": f"{len(vouchers)} szt., razem {minutes.time_text}" if many else v.time_text,
        "dla": f", dla: {v.recipient}" if v.recipient and not many else "",
        # Zwykle jedna firma za wszystkie, więc bez powtórzeń.
        "faktura": f"Fakturę wystawię na: {'; '.join(dict.fromkeys(invoices))}." * bool(invoices),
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
        if v.panel_card:  # samo zdjęcie: kadr i napisy składa dopiero przeglądarka
            return urljoin(settings.SITE_URL, v.panel_card.pictures[0].photo.file.url)
        name = v.design if v.kid_card else f"{v.occasion}{'-tor' * (v.design == 'tor')}"
        return f"{site}{name}.jpg"

    # Klikalne są tylko adresy naszej strony, nie to, co wpisał kupujący.
    link = rf"{re.escape(escape(settings.SITE_URL))}/(?:[\w/:.-]*[\w/-])?"
    message = EmailMultiAlternatives(subject, body, to=[vouchers[0].buyer_email])
    message.attach_alternative(render_to_string("www/email/voucher.html", {
        "cards": [(v, v.new_card and picture(v)) for v in vouchers],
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
    selling = shop.selling
    if not (selling or request.user.is_staff):
        raise Http404
    prices = shop.prices()
    initial = {"minutes": next(iter(prices))}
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
        v = Voucher.objects.create(
            occasion=data["occasion"], wishes=data["wishes"],
            status=Voucher.Status.UNPAID, minutes=data["minutes"], **form.look,
            recipient=data["recipient"], buyer_email=data["buyer_email"], invoice=True,
            buyer_name=data["invoice_name"],
            invoice_name=data["invoice_name"], invoice_address=data["invoice_address"],
            invoice_nip=data["invoice_nip"],
            price=prices[data["minutes"]], note="Zamówienie ze strony",
            instructor=shop.seller, ordered_online=True,
        )
        mail(order_subject(v), order_text([v], shop), v.buyer_email)
        mail(f"Nowe zamówienie vouchera nr {v.pk} ({v.price} zł)",
             render_to_string("www/email/zamowienie_admin.txt", {
                 "v": v, "title": title(v), "due": due(v, shop),
                 "admin": settings.SITE_URL + reverse("admin:www_voucher_change", args=[v.pk]),
             }), settings.VOUCHER_ORDERS_EMAIL)
        return redirect(order_path(v))
    return render(request, "www/voucher_kup.html", {
        "form": form, "shop": shop, "selling": selling, "payee": shop.payee,
        "pair": Voucher.FIXED_MINUTES[PAIR],
        "fixed": json.dumps(Voucher.FIXED_MINUTES),
        **cards(form, dict(form.fields["occasion"].choices)),
        "options": list(zip(form["minutes"], prices.values(), strict=True)),
    })


def save_card(voucher, data, look):
    """Warunek na stan jest w zapisie: lot umówiony w tej samej chwili zamyka zmiany."""
    fields = {**look, "wishes": data["wishes"]}
    # Puste imię to „na okaziciela”. Zaznaczone w adminie zostaje, razem z imieniem pod spodem.
    if data["recipient"] or not voucher.bearer:
        fields |= {"recipient": data["recipient"], "bearer": False}
    active = Voucher.objects.filter(pk=voucher.pk, status=Voucher.Status.ACTIVE)
    return active.update(**fields)


@csrf_exempt  # jak `buy`; bez podpisanego adresu nie da się nic zmienić
@never_cache
def order(request, token):
    """Strona kupującego (link w mailach): dane do przelewu, a po wpłacie karta do poprawienia
    i wydruku, dopóki lot nie jest umówiony. Na voucherze i pod kodem QR tego adresu nie ma.
    Wspólna płatność (lista numerów) pokazuje sumę, a po wpłacie linki do stron voucherów."""
    try:
        pks = signing.loads(token, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    vouchers = get_list_or_404(
        Voucher.objects.order_by("pk"), pk__in=pks if isinstance(pks, list) else [pks])
    # Z kilku liczą się te do zapłaty, potem ważne. Gdy zostaje jeden, to jest zwykła jego strona.
    s = Voucher.Status
    for group in ([s.UNPAID], [s.ACTIVE, s.BOOKED], [s.USED]):
        if match := [v for v in vouchers if v.status in group]:
            vouchers = match
            break
    v = vouchers[0]
    shop, card = VoucherShop.load(), {}
    if v.status == Voucher.Status.ACTIVE and len(vouchers) == 1:
        picks = {k: p for k, p in shop_picks(shop, v).items() if fits(p[1], v.occasion)}
        form = CardForm(picks, request.POST or None, initial={
            "design": v.key, "recipient": "" if v.bearer else v.recipient, "wishes": v.wishes,
        })
        if form.is_valid():
            if not save_card(v, form.cleaned_data, form.look):
                return redirect(request.path)  # strona powie, że lot jest już umówiony
            if "print" in request.POST:
                return redirect("www:voucher_print", code=v.code)
            return redirect(f"{request.path}?zapisane=1")
        card = {"form": form, "saved": "zapisane" in request.GET, **cards(
            form, [v.occasion], minutes=v.minutes, code=v.code, valid_until=v.valid_until)}
    page = render(request, "www/voucher_zamowienie.html", {
        **card, "v": v, "payee": shop.payee, "title": title(*vouchers),
        "nr": numbers(vouchers), "total": total(vouchers),
        "many": len(vouchers) > 1 and [(x, order_path(x)) for x in vouchers],
        "qr": shop.payee and transfer_qr(vouchers, shop.payee),
        "due": due(max(vouchers, key=lambda x: x.sold), shop),
    })
    page["Referrer-Policy"] = "no-referrer"  # adres jest kluczem: nie idzie na następną stronę
    return page
