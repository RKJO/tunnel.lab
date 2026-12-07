"""
Dane strony `made4.pl`: zgłoszenia z formularza „Kiedy lecimy?” i artykuły.

Zgłoszenie to NIE rezerwacja (docs/kiedy-lecimy-flyspot.md): klient i tak wysyła wiadomość na
WhatsAppie, a zapis w bazie służy liście w adminie i temu, żeby było widać, skąd przyszedł.
"""
import secrets
from datetime import timedelta

import markdown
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


# Bez 0, 1, I i O, jak na drukach i PDF-ach (`docs/voucher-druk/`).
# 8 znaków = 32**8 kodów, nie do zgadnięcia.
VOUCHER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def voucher_code():
    return "".join(secrets.choice(VOUCHER_ALPHABET) for _ in range(8))


def normalize_code(text):
    """Wpisany z myślnikiem, spacją albo małymi literami, jak na voucherze, to ten sam kod."""
    return text.replace("-", "").replace(" ", "").upper()


class Voucher(models.Model):
    """
    Voucher-prezent „Pierwszy lot z coachem” (docs/voucher.md). Kod z druku albo z PDF-u; QR na
    voucherze prowadzi na `/v/KOD`. Kod zapisany bez myślnika, wielkimi literami.
    """

    class Status(models.TextChoices):
        ACTIVE = "active", _("active")
        BOOKED = "booked", _("booked")
        USED = "used", _("used")
        CANCELLED = "cancelled", _("cancelled")

    class Design(models.TextChoices):
        # Karty w templates/www/voucher_druk/<wartość>.html (eksport z makiet).
        F = "f", _("red")
        B = "b", _("silver")
        FD = "fd", _("kids")
        BOMBKA = "bombka", _("Christmas: bauble")
        WSTAZKA = "wstazka", _("Christmas: ribbon")
        CHOINKA = "choinka", _("Christmas: tree")

    # Kod zawsze z `voucher_code` (admin go nie edytuje); 9 zostało po kodach z myślnikiem.
    code = models.CharField(_("code"), max_length=9, unique=True, default=voucher_code)
    minutes = models.PositiveSmallIntegerField(_("minutes"), choices=[(10, "10"), (15, "15")])
    valid_until = models.DateField(_("valid until"))
    sold = models.DateField(_("sold"), default=timezone.localdate)
    buyer_email = models.EmailField(_("buyer e-mail"), blank=True)
    recipient = models.CharField(_("recipient"), max_length=120, blank=True)
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    note = models.TextField(_("note"), blank=True)
    design = models.CharField(_("design"), max_length=10, choices=Design.choices, default=Design.F)
    sent = models.DateTimeField(_("e-mailed"), null=True, blank=True)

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
        return self.design in (self.Design.BOMBKA, self.Design.WSTAZKA, self.Design.CHOINKA)


class QuoteSettings(models.Model):
    """Cennik wyceny lotów (`/wycena/`): jeden wiersz w adminie.

    Strona może nadpisać stawki dla jednej wyceny; zapisuje się tylko tutaj.
    """

    TAX_MODES = (("ryczalt", _("lump-sum (on net revenue)")), ("liniowy", _("flat (on profit)")))

    coaching_hour = models.DecimalField(
        _("coaching per hour, gross (PLN)"), max_digits=8, decimal_places=2, default=800
    )
    time_10min = models.DecimalField(
        _("tunnel time per 10 min, gross (PLN)"), max_digits=8, decimal_places=2, default=450
    )
    coached_10min = models.DecimalField(
        _("tunnel time with coaching per 10 min, gross (PLN)"),
        max_digits=8,
        decimal_places=2,
        default=550,
    )
    cost_min = models.DecimalField(
        _("my tunnel cost per minute, gross (PLN)"), max_digits=8, decimal_places=2, default=39
    )
    vat_percent = models.DecimalField(_("VAT (%)"), max_digits=5, decimal_places=2, default=23)
    tax_mode = models.CharField(
        _("income tax"), max_length=10, choices=TAX_MODES, default="ryczalt"
    )
    tax_percent = models.DecimalField(
        _("income tax rate (%)"), max_digits=5, decimal_places=2, default=8.5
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
            "time10": f(self.time_10min),
            "coached10": f(self.coached_10min),
            "costMin": f(self.cost_min),
            "vat": f(self.vat_percent),
            "taxMode": self.tax_mode,
            "taxRate": f(self.tax_percent),
            "sellerName": self.seller_name,
            "sellerNip": self.seller_nip,
            "sellerAddress": self.seller_address,
            "footer": self.footer,
        }
