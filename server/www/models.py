"""
Dane strony `made4.pl`: zgłoszenia z formularza „Kiedy lecimy?” i artykuły.

Zgłoszenie to NIE rezerwacja (docs/kiedy-lecimy-flyspot.md): klient i tak wysyła wiadomość na
WhatsAppie, a zapis w bazie służy liście w adminie i temu, żeby było widać, skąd przyszedł.
"""
import re
import secrets
from calendar import monthrange
from datetime import timedelta

import markdown
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.urls import reverse
from django.utils import timezone
from django.utils.safestring import mark_safe
from django.utils.translation import gettext_lazy as _

# Klucz → etykieta w wiadomości WhatsApp. Te same klucze czyta JS strony (`booking.js`)
# i przyciski kafli (`?oferta=<klucz>`) — zmiana klucza to zmiana w trzech miejscach.
OFFERS = {
    "indywidualne": "zajęcia indywidualne",
    "aff": "przygotowanie do AFF",
    "dzieci": "lot dziecka",
}
LEVELS = {
    "first": "pierwszy raz",
    "few": "latałem kilka razy",
    "regular": "latam regularnie",
}


# Polityka prywatności obiecuje najwyżej 12 miesięcy (D13).
INQUIRY_RETENTION = timedelta(days=365)
# Nieopłacone zamówienie vouchera (polityka prywatności): termin wpłaty to kilka dni, reszta zapasu.
UNPAID_RETENTION = timedelta(days=60)


class Inquiry(models.Model):
    class Status(models.TextChoices):
        NEW = "new", _("new")
        CONTACTED = "contacted", _("contacted")
        CONFIRMED = "confirmed", _("confirmed")
        REJECTED = "rejected", _("rejected")

    created = models.DateTimeField(_("created"), auto_now_add=True)
    name = models.CharField(_("first name"), max_length=80)
    phone = models.CharField(_("phone"), max_length=30)
    level = models.CharField(_("level"), max_length=10, blank=True, choices=LEVELS.items())
    offer = models.CharField(_("offer"), max_length=20, blank=True, choices=OFFERS.items())
    slot_date = models.DateField(_("slot date"), null=True, blank=True)
    slot_from = models.TimeField(_("slot time"), null=True, blank=True)
    # Wpisany ręcznie termin, gdy FlySpot nie odpowiedział i kalendarza nie było.
    preferred = models.CharField(_("preferred date"), max_length=120, blank=True)
    message = models.TextField(_("message"), max_length=2000, blank=True)
    # UTM i `referrer` z wejścia na stronę — tylko niepuste klucze.
    source = models.JSONField(_("source"), default=dict, blank=True)
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.NEW
    )

    class Meta:
        ordering = ["-created"]
        verbose_name = _("inquiry")
        verbose_name_plural = _("inquiries")

    def __str__(self):
        return f"{self.name} ({self.created:%Y-%m-%d})"

    @classmethod
    def purge(cls):
        """Usuwa zgłoszenia starsze niż `INQUIRY_RETENTION`; zwraca ich liczbę."""
        return cls.objects.filter(created__lt=timezone.now() - INQUIRY_RETENTION).delete()[0]


class Like(models.Model):
    """
    Licznik polubień karty „Zobacz w 3D”: sama liczba przy rekordzie, bez śladu, kto polubił
    (przeglądarka pamięta to u siebie). `target` to `<typ>:<slug>`, jak adres playera.
    """

    target = models.CharField(max_length=140, unique=True)
    count = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"{self.target}: {self.count}"


class Article(models.Model):
    """
    Artykuł strony (decyzja 16.10): treść w Markdownie, edytowana w adminie, renderowana na
    serwerze. Jedynym autorem jest właściciel, więc HTML w treści przechodzi bez filtrowania.
    """

    title = models.CharField(_("title"), max_length=160)
    slug = models.SlugField(_("slug"), max_length=160, unique=True)
    lead = models.CharField(_("lead"), max_length=300, blank=True)
    body = models.TextField(_("body (Markdown)"), blank=True)
    cover = models.FileField(_("cover"), upload_to="articles/", blank=True)
    # Podstrona oferty, na której artykuł się pojawia; puste = tylko lista artykułów.
    offer = models.CharField(_("offer"), max_length=20, blank=True, choices=OFFERS.items())
    published = models.BooleanField(_("published"), default=False)
    updated = models.DateTimeField(_("changed"), auto_now=True)

    class Meta:
        ordering = ["-updated"]
        verbose_name = _("article")
        verbose_name_plural = _("articles")

    def __str__(self):
        return self.title

    def get_absolute_url(self):
        return reverse("www:article", args=[self.slug])

    def html(self):
        return mark_safe(markdown.markdown(self.body, extensions=["extra"]))  # noqa: S308


class ArticleImage(models.Model):
    """Zdjęcie do wstawienia w treść: admin podaje gotowy kod `![opis](url)`."""

    article = models.ForeignKey(
        Article, on_delete=models.CASCADE, related_name="images", verbose_name=_("article")
    )
    file = models.FileField(_("file"), upload_to="articles/")
    alt = models.CharField(_("description"), max_length=160, blank=True)

    class Meta:
        verbose_name = _("image")
        verbose_name_plural = _("images")

    def __str__(self):
        return self.alt or self.file.name


MIN_MINUTES, MINUTES_STEP = 10, 5
# Podpowiedzi w generatorze; wpisać można też inną wielokrotność 5.
MINUTES_PRESETS = (10, 15, 20, 30, 45, 60, 90, 120)


def validate_minutes_step(value):
    if value % MINUTES_STEP:
        raise ValidationError(
            _("Minutes go in steps of %(step)s."), params={"step": MINUTES_STEP}, code="step"
        )


# Bez 0, 1, I i O, jak na drukach i PDF-ach (`docs/voucher-druk/`).
# 8 znaków = 32**8 kodów, nie do zgadnięcia.
VOUCHER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def voucher_code():
    return "".join(secrets.choice(VOUCHER_ALPHABET) for _ in range(8))


def months_later(day, n):
    """Ten sam dzień miesiąca `n` miesięcy później; 31.01 + 1 to ostatni dzień lutego."""
    year, month = divmod(day.month - 1 + n, 12)
    year += day.year
    return day.replace(year=year, month=month + 1, day=min(day.day, monthrange(year, month + 1)[1]))


def normalize_code(text):
    """Wpisany z myślnikiem, spacją albo małymi literami, jak na voucherze, to ten sam kod."""
    return text.replace("-", "").replace(" ", "").upper()


class Voucher(models.Model):
    """
    Voucher-prezent „Pierwszy lot z coachem” (docs/voucher.md). Kod z druku albo z PDF-u; QR na
    voucherze prowadzi na `/v/KOD`. Kod zapisany bez myślnika, wielkimi literami.
    """

    class Status(models.TextChoices):
        # Zamówiony na stronie, czeka na przelew: kodu nikt jeszcze nie zna, /v/KOD go nie pokazuje.
        UNPAID = "unpaid", _("awaiting payment")
        ACTIVE = "active", _("active")
        BOOKED = "booked", _("booked")
        USED = "used", _("used")
        CANCELLED = "cancelled", _("cancelled")

    class Design(models.TextChoices):
        # Karty w templates/www/voucher_druk/<wartość>.html (eksport z makiet).
        F = "f", _("red")
        R = "r", _("red background")
        B = "b", _("silver")
        FD = "fd", _("kids")
        DK = "dk", _("kids: cartoon")
        BOMBKA = "bombka", _("Christmas: bauble")
        MIKOLAJ = "mikolaj", _("Christmas: bauble in a Santa hat")
        DKS = "dks", _("Christmas: kids cartoon")
        WSTAZKA = "wstazka", _("Christmas: ribbon")
        CHOINKA = "choinka", _("Christmas: tree")

    # Kod zawsze z `voucher_code` (admin go nie edytuje); 9 zostało po kodach z myślnikiem.
    code = models.CharField(_("code"), max_length=9, unique=True, default=voucher_code)
    # Dowolny czas lotu: od 10 minut, co 5 (tunel sprzedaje czas w takich odcinkach).
    minutes = models.PositiveSmallIntegerField(
        _("minutes"), validators=[MinValueValidator(MIN_MINUTES), validate_minutes_step]
    )
    valid_until = models.DateField(_("valid until"))
    sold = models.DateField(_("sold"), default=timezone.localdate)
    buyer_email = models.EmailField(_("buyer e-mail"), blank=True)
    recipient = models.CharField(_("recipient"), max_length=120, blank=True)
    # Imienny: na karcie jest „Dla” z imieniem obdarowanego (albo pusta linia do wpisania ręcznie).
    # Dalej można go podarować komuś innemu; na okaziciela nie ma miejsca na imię.
    personal = models.BooleanField(_("with the recipient's name"), default=False)
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    note = models.TextField(_("note"), blank=True)
    design = models.CharField(_("design"), max_length=10, choices=Design.choices, default=Design.F)
    sent = models.DateTimeField(_("e-mailed"), null=True, blank=True)
    # Cena z zamówienia na stronie; cennik w VoucherShop może się później zmienić.
    price = models.PositiveIntegerField(_("price (PLN)"), null=True, blank=True)
    # Zamówiony na stronie (nie w generatorze): tylko takie nieopłacone znikają same
    # (`purge_unpaid`), a ważność po wpłacie liczy się od dnia wpłaty.
    ordered_online = models.BooleanField(_("ordered on the site"), default=False, editable=False)

    class Meta:
        ordering = ["-sold", "code"]
        verbose_name = _("voucher")
        verbose_name_plural = _("vouchers")

    def __str__(self):
        return f"{self.code[:4]}-{self.code[4:]}"

    def save(self, *args, **kwargs):
        self.code = normalize_code(self.code)
        super().save(*args, **kwargs)

    @property
    def festive(self):
        """Świąteczne karty mają własne style druku (voucher_druk/_s.css), pozostałe wspólne."""
        return self.design in (
            self.Design.BOMBKA, self.Design.MIKOLAJ, self.Design.DKS, self.Design.WSTAZKA,
            self.Design.CHOINKA,
        )

    @classmethod
    def purge_unpaid(cls):
        """Usuwa zamówienia ze strony „czeka na wpłatę” starsze niż `UNPAID_RETENTION`. Spóźniony
        przelew: nowy voucher z generatora. Nieopłacone z generatora zostają: anuluje je admin."""
        old = timezone.localdate() - UNPAID_RETENTION
        return cls.objects.filter(
            status=cls.Status.UNPAID, ordered_online=True, sold__lt=old
        ).delete()[0]


class QuoteSettings(models.Model):
    """Cennik wyceny lotów (`/wycena/`): jeden wiersz w adminie.

    Strona może nadpisać stawki dla jednej wyceny; zapisuje się tylko tutaj.
    """

    # Rafał 7.12: rozliczenie gotówkowe, bez VAT i podatku. Czas osobno = cennik tunelu.
    coaching_hour = models.DecimalField(
        _("coaching per hour (PLN)"), max_digits=8, decimal_places=2, default=800
    )
    coached_10min = models.DecimalField(
        _("tunnel time with coaching per 10 min (PLN)"), max_digits=8, decimal_places=2, default=550
    )
    tunnel_hour = models.DecimalField(
        _("tunnel time per hour, standard (PLN)"), max_digits=8, decimal_places=2, default=2730
    )
    package_hours = models.DecimalField(
        _("package from (hours)"), max_digits=5, decimal_places=2, default=2
    )
    package_price = models.DecimalField(
        _("package price for those hours (PLN)"), max_digits=8, decimal_places=2, default=4300
    )
    seller_name = models.CharField(_("seller name"), max_length=200, default="Made4 Rafał Jóźwiak")
    seller_nip = models.CharField(_("seller NIP"), max_length=20, blank=True)
    seller_address = models.TextField(_("seller address"), blank=True)
    footer = models.CharField(
        _("PDF footer"),
        max_length=300,
        default="made4.pl · lecimy@made4.pl · WhatsApp +48 531 356 412",
    )

    class Meta:
        verbose_name = _("quote pricing")
        verbose_name_plural = _("quote pricing")

    def __str__(self):
        return str(self._meta.verbose_name)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]

    def as_dict(self):
        f = float
        return {
            "coachHour": f(self.coaching_hour),
            "coached10": f(self.coached_10min),
            "tunnelHour": f(self.tunnel_hour),
            "packageHours": f(self.package_hours),
            "packagePrice": f(self.package_price),
            "sellerName": self.seller_name,
            "sellerNip": self.seller_nip,
            "sellerAddress": self.seller_address,
            "footer": self.footer,
        }


def default_shop_designs():
    return ["f", "b", "fd", "bombka", "wstazka", "choinka"]


class VoucherShop(models.Model):
    """Sprzedaż voucherów na stronie (`/voucher/kup/`): jeden wiersz w adminie, domyślnie wyłączona.

    Bez bramki płatności: zamówienie tworzy voucher „czeka na wpłatę”, klient dostaje dane do
    przelewu, a po wpłacie admin oznacza go jako opłacony i voucher idzie mailem.
    """

    enabled = models.BooleanField(_("selling on the site"), default=False)
    festive = models.BooleanField(_("Christmas designs on the site"), default=True)
    # Wzory do wyboru w sklepie; nowy wzór trafia tu dopiero po zaznaczeniu w adminie.
    designs = models.JSONField(_("designs on the site"), default=default_shop_designs, blank=True)
    price_10 = models.PositiveIntegerField(_("price for 10 min (PLN)"), null=True, blank=True)
    price_15 = models.PositiveIntegerField(_("price for 15 min (PLN)"), null=True, blank=True)
    account_name = models.CharField(_("transfer recipient"), max_length=70, default="Rafał Jóźwiak")
    account_number = models.CharField(_("account number"), max_length=40, blank=True)
    blik_phone = models.CharField(_("phone for BLIK"), max_length=20, blank=True)
    pay_days = models.PositiveSmallIntegerField(_("days to pay"), default=7)

    class Meta:
        verbose_name = _("voucher shop")
        verbose_name_plural = _("voucher shop")

    def __str__(self):
        return str(self._meta.verbose_name)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def clean(self):
        if self.account_number and len(self.nrb) != 26:
            raise ValidationError({"account_number": _("A Polish account number has 26 digits.")})
        if self.enabled and not (self.nrb and self.prices()):
            raise ValidationError(_("To sell on the site, set the account number and a price."))

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]

    @property
    def nrb(self):
        return re.sub(r"\D", "", self.account_number)

    @property
    def nrb_pretty(self):
        """Numer konta w grupach, jak w banku: 12 3456 7890 …"""
        n = self.nrb
        return " ".join([n[:2]] + [n[i:i + 4] for i in range(2, len(n), 4)])

    def prices(self):
        """Minuty → cena, tylko z ustawioną ceną (bez ceny wariant nie jest w sprzedaży)."""
        return {m: p for m, p in ((10, self.price_10), (15, self.price_15)) if p}
