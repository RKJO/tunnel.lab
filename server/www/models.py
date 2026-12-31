"""
Dane strony `made4.pl`: zgłoszenia z formularza „Kiedy lecimy?” i artykuły.

Zgłoszenie to NIE rezerwacja (docs/kiedy-lecimy-flyspot.md): klient i tak wysyła wiadomość na
WhatsAppie, a zapis w bazie służy liście w adminie i temu, żeby było widać, skąd przyszedł.
"""
import re
import secrets
from calendar import monthrange
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

import markdown
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.urls import reverse
from django.utils import timezone
from django.utils.safestring import mark_safe
from django.utils.translation import gettext_lazy as _

from .karty import KID_CARDS, OCCASIONS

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
UNDO_TIME = timedelta(days=7)  # tyle po aktywacji da się ją cofnąć
VAT = Decimal("0.23")  # stawka do potwierdzenia z księgową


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

    class Meta:
        verbose_name = _("like")
        verbose_name_plural = _("likes")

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


def months_later(day, n):
    """Ten sam dzień miesiąca `n` miesięcy później; 31.01 + 1 to ostatni dzień lutego."""
    year, month = divmod(day.month - 1 + n, 12)
    year += day.year
    return day.replace(year=year, month=month + 1, day=min(day.day, monthrange(year, month + 1)[1]))


def default_valid_until():
    """12 miesięcy od wystawienia (w sklepie: od zamówienia); aktywacja tej daty nie przesuwa."""
    return months_later(timezone.localdate(), 12)


def check_flight(day, time, place):
    """Umówiony lot: dzień, godzina i miejsce razem albo wcale (stan „umówiony” ich nie wymaga)."""
    if any((day, time, place)) and not all((day, time, place)):
        raise ValidationError(_("Enter the flight date, time and tunnel together, or none."))


def plural(n, one, few, many):
    """Rzeczownik po liczbie: 1 minuta, 2–4 minuty (bez 12–14), reszta minut."""
    if n == 1:
        return one
    return few if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else many


def normalize_code(text):
    """Wpisany z myślnikiem, spacją albo małymi literami, jak na voucherze, to ten sam kod."""
    return text.replace("-", "").replace(" ", "").upper()


class Voucher(models.Model):
    """
    Voucher-prezent „Pierwszy lot z coachem” (docs/voucher.md). Kod z druku albo z PDF-u; QR na
    voucherze prowadzi na `/v/KOD`. Kod zapisany bez myślnika, wielkimi literami.
    """

    class Status(models.TextChoices):
        # Przed rozliczeniem (gotówka, przelew albo BLIK): /v/KOD go nie pokazuje. Aktywuje go
        # admin albo instruktor, który go wystawił.
        UNPAID = "unpaid", _("inactive")
        ACTIVE = "active", _("active")
        BOOKED = "booked", _("booked")
        USED = "used", _("used")
        CANCELLED = "cancelled", _("cancelled")

    class Design(models.TextChoices):
        # Karty w templates/www/voucher_druk/<wartość>.html (eksport z makiet); KADR i TOR to
        # jeden szablon karta.html, a okazje do niego są w karty.py.
        F = "f", _("red")
        B = "b", _("silver")
        FD = "fd", _("kids")
        BOMBKA = "bombka", _("Christmas: bauble")
        WSTAZKA = "wstazka", _("Christmas: ribbon")
        CHOINKA = "choinka", _("Christmas: tree")
        KADR = "kadr", _("full image")
        TOR = "tor", _("flight line")
        # Karty dziecka: stała ilustracja, a w niej wielkie imię (karty.KID_CARDS).
        WARKOCZE = "warkocze", _("superhero with braids")
        BOHATER = "bohater", _("superhero")
        LOTNICY = "lotnicy", _("little pilots")
        LITERY = "litery", _("kids on letters")
        OWN = "wlasna", _("card from the panel")  # wygląd ma `own_card`

    class Occasion(models.TextChoices):
        ANY = "any", _("any occasion")
        KID = "kid", _("for a child")
        BIRTHDAY = "birthday", _("birthday")
        AFF = "aff", _("before an AFF course")
        PAIR = "pair", _("for two")

    class Place(models.TextChoices):
        WARSAW = "warszawa", "FlySpot Warszawa"
        KATOWICE = "katowice", "FlySpot Katowice"

    ADDRESSES = {Place.WARSAW: "ul. Wspólna Droga 1, 05-850 Mory",
                 Place.KATOWICE: "ul. Chorzowska 100, 40-101 Katowice"}

    # Ile dni przed końcem ważności idzie przypomnienie (mail_reminders).
    REMIND_DAYS = 30

    # Okazje ze stałym czasem; dla dwojga to razem, po 10 minut na osobę (najmniej, ile sprzedaje
    # się na osobę, ustalenie z FlySpot).
    FIXED_MINUTES = {Occasion.AFF: 15, Occasion.PAIR: 20}

    # Kod zawsze z `voucher_code` (admin go nie edytuje); 9 zostało po kodach z myślnikiem.
    code = models.CharField(_("code"), max_length=9, unique=True, default=voucher_code)
    # Sklep sprzedaje tylko minuty z cennika (VoucherShop); generator w adminie dowolną liczbę.
    minutes = models.PositiveSmallIntegerField(
        _("minutes"), validators=[MinValueValidator(1), MaxValueValidator(60)]
    )
    valid_until = models.DateField(_("valid until"), default=default_valid_until)
    sold = models.DateField(_("sold"), default=timezone.localdate)
    # Kto zamówił: żeby potem odróżnić vouchery, także te bez e-maila.
    buyer_name = models.CharField(_("buyer (name and surname)"), max_length=120, blank=True)
    buyer_email = models.EmailField(_("buyer e-mail"), blank=True)
    recipient = models.CharField(_("recipient"), max_length=120, blank=True)
    occasion = models.CharField(
        _("occasion"), max_length=10, choices=Occasion.choices, default=Occasion.ANY
    )
    wishes = models.CharField(
        _("wishes"), max_length=200, blank=True,
        help_text=_("Printed on the cards with a name; the older ones do not have them."),
    )
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    note = models.TextField(_("note"), blank=True)
    design = models.CharField(_("design"), max_length=10, choices=Design.choices, default=Design.F)
    own_card = models.ForeignKey(
        "VoucherCard", models.PROTECT, null=True, blank=True, editable=False,
        related_name="vouchers", verbose_name=_("card from the panel"),
    )
    sent = models.DateTimeField(_("e-mailed"), null=True, blank=True)
    # Na okaziciela: karta bez pól „Dla” i „Od” do wpisania imion.
    bearer = models.BooleanField(_("to bearer (no To/From lines)"), default=False)
    # Faktura: w sklepie zawsze (dane podaje kupujący), w adminie z wyboru. „Wystawiona” zaznacza
    # Rafał po wystawieniu jej w programie księgowym.
    # Kto wystawił (generator) albo czyj jest sklep (zamówienie ze strony): instruktor widzi
    # w adminie tylko swoje vouchery. Pieniądze idą zawsze na konto sklepu (`VoucherShop.payee`).
    instructor = models.ForeignKey(
        "auth.User", models.SET_NULL, null=True, blank=True, related_name="vouchers",
        verbose_name=_("instructor"),
    )
    invoice = models.BooleanField(_("invoice"), default=False)
    invoice_name = models.CharField(_("invoice: name or company"), max_length=200, blank=True)
    invoice_address = models.CharField(_("invoice: address"), max_length=300, blank=True)
    invoice_nip = models.CharField(_("invoice: NIP"), max_length=13, blank=True)
    invoice_issued = models.BooleanField(_("invoice issued"), default=False)
    # Do zapłaty w chwili wystawienia (VoucherShop.price); cennik może się później zmienić.
    price = models.DecimalField(_("price (PLN)"), max_digits=8, decimal_places=2, null=True,
                                blank=True)
    # Umówiony lot, nieobowiązkowo: pokazuje go /v/KOD i plik do kalendarza. Godzina z zegara
    # w Warszawie, bez strefy, bo panel działa w UTC; chwilę liczy `flight`.
    flight_date = models.DateField(_("flight date"), null=True, blank=True)
    flight_time = models.TimeField(_("flight time"), null=True, blank=True)
    flight_place = models.CharField(_("tunnel"), max_length=10, choices=Place.choices, blank=True)
    # Adres zostawiony na /v/KOD: przypomnienie idzie na niego zamiast do kupującego.
    recipient_email = models.EmailField(_("recipient e-mail"), blank=True)
    reminded = models.DateTimeField(_("reminded"), null=True, blank=True)
    # Zamówiony na stronie, nie w generatorze: tylko takie nieopłacone znikają same.
    ordered_online = models.BooleanField(default=False, editable=False)
    # Pierwszy dzień, w którym był opłacony: zostaje po anulowaniu, więc rekord nie znika sam.
    paid = models.DateField(null=True, blank=True, editable=False)
    # `sold` sprzed aktywacji: bez niej cofnięcie zgubiłoby datę zamówienia i termin wpłaty.
    sold_before = models.DateField(null=True, blank=True, editable=False)

    class Meta:
        ordering = ["-sold", "code"]
        verbose_name = _("voucher")
        verbose_name_plural = _("vouchers")

    def __str__(self):
        return f"{self.code[:4]}-{self.code[4:]}"

    def save(self, *args, **kwargs):
        self.code = normalize_code(self.code)
        if not self.paid and self.status not in (self.Status.UNPAID, self.Status.CANCELLED):
            self.paid = timezone.localdate()
        if self.status == self.Status.UNPAID and self.sold_before:  # cofnięty ręcznie, na liście
            self.sold, self.sold_before = self.sold_before, None
        if self.status not in (self.Status.BOOKED, self.Status.USED):  # odwołany lot
            self.flight_date, self.flight_time, self.flight_place = None, None, ""
        if self.status in (self.Status.USED, self.Status.CANCELLED):
            self.recipient_email = ""  # był tylko do przypomnienia
        super().save(*args, **kwargs)

    def clean(self):
        check_flight(self.flight_date, self.flight_time, self.flight_place)
        self.invoice_nip = re.sub(r"[\s-]", "", self.invoice_nip)
        if self.invoice_nip and not re.fullmatch(r"\d{10}", self.invoice_nip):
            raise ValidationError({"invoice_nip": _("NIP has 10 digits.")})
        if self.invoice and not (self.invoice_name.strip() and self.invoice_address.strip()):
            raise ValidationError(_("An invoice needs the buyer's name and address."))
        fixed = self.FIXED_MINUTES.get(self.occasion)
        if fixed and self.minutes and self.minutes != fixed:
            raise ValidationError(_("A voucher “%(occasion)s” has %(minutes)s minutes.")
                                  % {"occasion": self.get_occasion_display(), "minutes": fixed})

    @classmethod
    def activate(cls, vouchers):
        """Rozliczone zaczynają działać. Ważność liczy się od wystawienia, więc zostaje."""
        today = timezone.localdate()
        return vouchers.filter(status=cls.Status.UNPAID).update(
            status=cls.Status.ACTIVE, sold_before=models.F("sold"), sold=today, paid=today)

    @classmethod
    def undo_activation(cls, vouchers):
        """Pomyłkowa aktywacja: stan i data jak przedtem. Kod, ważność, `sent` i `paid` zostają,
        a z `paid` rekord nie zniknie w `purge_unpaid`."""
        return vouchers.filter(
            status=cls.Status.ACTIVE, sold_before__isnull=False, invoice_issued=False,
            paid__gte=timezone.localdate() - UNDO_TIME,
        ).update(status=cls.Status.UNPAID, sold=models.F("sold_before"), sold_before=None)

    @property
    def can_undo(self):
        return (self.status == self.Status.ACTIVE and self.sold_before is not None
                and not self.invoice_issued and self.paid >= timezone.localdate() - UNDO_TIME)

    @property
    def new_card(self):
        """Karta z imieniem, życzeniami i obrazem (voucher_druk/karta.html)."""
        return self.design in NEW_CARDS

    @property
    def template(self):
        return f"www/voucher_druk/{'karta' if self.new_card else self.design}.html"

    @property
    def kid_card(self):
        return self.design in KID_CARDS

    @property
    def key(self):
        """Wzór w formularzach (wzory.py): karty z panelu mają po jednym kluczu."""
        return f"k{self.own_card_id}" if self.panel_card else self.design

    @property
    def panel_card(self):
        """Karta z panelu; po zmianie wzoru na inny `own_card` nic już nie znaczy."""
        return self.own_card if self.design == self.Design.OWN else None

    @property
    def card(self):
        """Tytuł i tekst, gdy nie ma życzeń. Karta dziecka ma własny tytuł na każdą okazję."""
        if self.kid_card:
            return {**OCCASIONS[self.Occasion.KID], "title": KID_CARDS[self.design]}
        texts = OCCASIONS[self.occasion]
        if own := self.panel_card:  # puste pola karty z panelu dają teksty okazji
            return {"title": own.title or texts["title"], "text": own.text or texts["text"]}
        return texts

    @property
    def for_two(self):
        """Jedna karta i jeden kod na dwie osoby; `minutes` to czas razem."""
        return self.occasion == self.Occasion.PAIR

    @property
    def reminds(self):
        """Czy przypomnienie jest jeszcze przed nim: wtedy /v/KOD pyta o adres."""
        ahead = self.valid_until - timezone.localdate() > timedelta(days=self.REMIND_DAYS)
        return ahead and self.status == self.Status.ACTIVE and not self.reminded

    @property
    def flight(self):
        """Początek umówionego lotu w czasie warszawskim albo None."""
        if not self.flight_date or self.status != self.Status.BOOKED:
            return None
        return datetime.combine(self.flight_date, self.flight_time, ZoneInfo("Europe/Warsaw"))

    @property
    def meeting(self):
        return self.flight and self.flight - timedelta(minutes=30)

    @property
    def address(self):
        return self.ADDRESSES.get(self.flight_place, "")

    @property
    def each(self):
        """Minuty na osobę w voucherze dla dwojga."""
        return self.minutes // 2

    @property
    def time_text(self):
        """„15 minut”, a dla dwojga „20 minut (dla dwóch osób, po 10 minut)”."""
        two = f" (dla dwóch osób, po {self.each} minut)" if self.for_two else ""
        return f"{self.minutes} {self.minutes_word}{two}"

    @property
    def minutes_word(self):
        return plural(self.minutes, "minuta", "minuty", "minut")

    @property
    def festive(self):
        """Świąteczne karty mają własne style druku (voucher_druk/_s.css), pozostałe wspólne."""
        return self.design in (self.Design.BOMBKA, self.Design.WSTAZKA, self.Design.CHOINKA)

    @property
    def expired(self):
        """Umówiony lot może wypaść po dacie ważności: wtedy voucher nie „minął”."""
        return self.status == self.Status.ACTIVE and self.valid_until < timezone.localdate()

    @classmethod
    def purge_unpaid(cls):
        """Usuwa nieopłacone zamówienia ze strony starsze niż `UNPAID_RETENTION`, także anulowane.
        Zostaje raz opłacony (`paid`, a w starszych: poszedł mailem albo ma fakturę), także po
        cofnięciu aktywacji. Voucher z generatora też: jego kartka może już być wydrukowana, anuluje
        go człowiek."""
        old = timezone.localdate() - UNPAID_RETENTION
        return cls.objects.filter(
            status__in=[cls.Status.UNPAID, cls.Status.CANCELLED], paid=None, sent=None,
            invoice_issued=False, ordered_online=True, sold__lt=old,
        ).delete()[0]


NEW_CARDS = (Voucher.Design.KADR, Voucher.Design.TOR, *KID_CARDS, Voucher.Design.OWN)
# Do wyboru dla nowych voucherów (wzory.py). „Pełny obraz” i „Tor” zostają tym, które je mają.
DESIGNS = [
    d for d in Voucher.Design.choices
    if d[0] not in (Voucher.Design.OWN, Voucher.Design.KADR, Voucher.Design.TOR)
]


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


def start_text(name):
    """Startowa treść maila; potem poprawia się ją w adminie („Sklep z voucherami”)."""
    path = Path(__file__).parent / "templates/www/email" / name
    return path.read_text(encoding="utf-8")


def order_mail_text():
    return start_text("zamowienie.txt")


def voucher_mail_text():
    return start_text("vouchery.txt")


def reminder_mail_text():
    return start_text("przypomnienie.txt")


def shop_designs():
    """Lista wprost: nowy wzór wchodzi do sprzedaży dopiero po zaznaczeniu w adminie."""
    return ["f", "b", "fd", "bombka", "wstazka", "choinka"]


class VoucherShop(models.Model):
    """Sprzedaż voucherów na stronie (`/voucher/kup/`): jeden wiersz w adminie, domyślnie wyłączona.

    Bez bramki płatności: zamówienie tworzy nieaktywny voucher, klient dostaje dane do przelewu,
    a po wpłacie admin go aktywuje i voucher idzie mailem.
    """

    enabled = models.BooleanField(_("selling on the site"), default=False)
    # Wartości z Voucher.Design; w adminie pola do zaznaczenia.
    designs = models.JSONField(_("designs on the site"), default=shop_designs)
    net_10 = models.DecimalField(_("net price for 10 min (PLN)"), max_digits=8, decimal_places=2,
                                 default=550)
    # Dane do przelewu ma sprzedawca na swoim koncie (Payee): na nie idą wszystkie wpłaty, także
    # za vouchery instruktorów i przy wyłączonym sklepie. Zamówienia ze strony są jego.
    seller = models.ForeignKey(
        "auth.User", models.PROTECT, null=True, blank=True, related_name="+",
        limit_choices_to={"payee__isnull": False},
        verbose_name=_("seller (their transfer details)"),
    )
    pay_days = models.PositiveSmallIntegerField(_("days to pay"), default=7)
    # Maile do kupującego; wartości za {…} wstawia `sklep.order_text` i `sklep.voucher_text`.
    order_mail = models.TextField(
        _("e-mail: transfer details"), default=order_mail_text,
        help_text=_("Filled in by itself: {przelew} amount, account, title, due date and BLIK; "
                    "{link} page with these details and a QR code; {minuty}; {dla} recipient; "
                    "{faktura} invoice details, if there is an invoice."),
    )
    voucher_mail = models.TextField(
        _("e-mail: voucher"), default=voucher_mail_text,
        help_text=_("Filled in by itself: {vouchery} code, minutes, expiry date and print link "
                    "of each voucher; {jest voucher} “jest voucher” or “są vouchery (3 szt.)”; "
                    "{osoby} “jedna osoba i jeden lot”, or two people if it is for two."),
    )
    reminder_mail = models.TextField(
        _("e-mail: reminder 30 days before expiry"), default=reminder_mail_text,
        help_text=_("Filled in by itself: {link} the voucher page; {kod}; {data} expiry date; "
                    "{minuty}. Goes once, to the recipient if they left an address, otherwise to "
                    "the buyer; not when the flight is booked."),
    )

    class Meta:
        verbose_name = _("voucher shop")
        verbose_name_plural = _("voucher shop")

    def __str__(self):
        return str(self._meta.verbose_name)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def clean(self):
        if self.enabled and not self.payee:
            raise ValidationError(_("To sell on the site, choose a seller with transfer details."))
        if self.enabled and not self.selling:
            raise ValidationError(_("To sell on the site, choose at least one design."))

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]

    @property
    def selling(self):
        """Sprzedaje włączony sklep, który ma dane do przelewu i choć jedną kartę do wyboru."""
        from .wzory import shop_picks  # wzory.py importuje ten moduł

        return bool(self.enabled and self.payee and shop_picks(self))

    @property
    def payee(self):
        """Dane do przelewu sprzedawcy albo None (nie wybrano go, nie ma danych)."""
        return getattr(self.seller, "payee", None)

    def price(self, minutes, invoice):
        """Do zapłaty: netto proporcjonalnie do minut, z fakturą plus VAT."""
        net = Decimal(self.net_10) * minutes / 10
        return (net * (1 + VAT) if invoice else net).quantize(Decimal("0.01"))

    def prices(self):
        """Minuty → cena w sklepie: tam zawsze z fakturą, więc brutto. 20 to voucher dla dwojga."""
        pair = Voucher.FIXED_MINUTES[Voucher.Occasion.PAIR]
        return {m: self.price(m, invoice=True) for m in (10, 15, pair)}


class Payee(models.Model):
    """Dane do przelewu z konta w adminie; kupujący płacą na dane sprzedawcy z `VoucherShop`."""

    user = models.OneToOneField(
        "auth.User", models.CASCADE, related_name="payee", verbose_name=_("instructor")
    )
    account_name = models.CharField(_("transfer recipient"), max_length=70)
    account_number = models.CharField(_("account number"), max_length=40)
    blik_phone = models.CharField(_("phone for BLIK"), max_length=20, blank=True)

    class Meta:
        verbose_name = _("transfer details")
        verbose_name_plural = _("transfer details")

    def __str__(self):
        return f"{self.account_name} ({self.user})"

    def clean(self):
        if len(self.nrb) != 26:
            raise ValidationError({"account_number": _("A Polish account number has 26 digits.")})

    @property
    def nrb(self):
        return re.sub(r"\D", "", self.account_number)

    @property
    def nrb_pretty(self):
        """Numer konta w grupach, jak w banku: 12 3456 7890 …"""
        n = self.nrb
        return " ".join([n[:2]] + [n[i:i + 4] for i in range(2, len(n), 4)])


# Czego przy wydruku i na stronie wymagają dostawcy obrazu Nieba (sprawdzone 2026-12-23):
# - EOxCloudless 2017: CC BY 4.0 (WMTSCapabilities.xml; roczniki od 2018 są niekomercyjne), więc
#   autor, adres, licencja i znak, że obraz jest zmieniony, czytelnie i blisko zdjęcia;
# - ortofotomapa GUGiK: bezpłatna w dowolnym celu, podajemy źródło;
# - Copernicus DEM GLO-30, art. 6 licencji: słowo w słowo formuła dla danych przetworzonych oraz
#   zdanie o braku odpowiedzialności (wolno je przetłumaczyć).
# Źródła obrazu są też w public/sky/podhale/terrain.json: nowy teren to nowy podpis.
SKY_CREDIT = (
    "Zdjęcia satelitarne: EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains "
    "modified Copernicus Sentinel data 2017), CC BY 4.0 "
    "https://creativecommons.org/licenses/by/4.0/, obraz zmieniony. "
    "Ortofotomapa: Główny Urząd Geodezji i Kartografii, Geoportal.gov.pl. "
    "Teren: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and "
    "Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights "
    "reserved. Organizacje odpowiedzialne za program Copernicus nie ponoszą odpowiedzialności za "
    "wykorzystanie danych Copernicus WorldDEM-30."
)


class VoucherPhoto(models.Model):
    """Zdjęcie do kart voucherów: z Laboratorium albo wgrane w panelu. Plik się nie zmienia."""

    class Scenery(models.TextChoices):
        # Wartości to `scenery.kind` z Laboratorium.
        TUNNEL = "tunnel", _("tunnel")
        SKY = "sky", _("sky")

    file = models.FileField(_("photo"), upload_to="vouchers/")
    name = models.CharField(_("name"), max_length=120, blank=True)
    scenery = models.CharField(
        _("scenery"), max_length=10, choices=Scenery.choices, blank=True,
        help_text=_("“Sky” adds the credits for the satellite images and the map to the print."),
    )
    credit = models.TextField(
        _("credits"), blank=True, help_text=_("Author or source; printed under the voucher card."),
    )
    created = models.DateTimeField(_("added"), auto_now_add=True)

    class Meta:
        ordering = ["-pk"]
        verbose_name = _("voucher photo")
        verbose_name_plural = _("voucher photos")

    def __str__(self):
        return self.name or f"#{self.pk}"

    @property
    def credits(self):
        """Podpis do druku. Źródła Nieba dochodzą zawsze, więc własny dopisek ich nie zastąpi."""
        sky = SKY_CREDIT if self.scenery == self.Scenery.SKY else ""
        return "\n".join(filter(None, [self.credit.strip(), sky]))

    def delete(self, *args, **kwargs):
        done = super().delete(*args, **kwargs)
        self.file.delete(save=False)
        return done


class VoucherCard(models.Model):
    """Karta vouchera złożona w panelu ze zdjęcia i tekstów („Karty voucherów”)."""

    class Layout(models.TextChoices):
        # Style `.u--<wartość>` w static/www/voucher/karta.css, znaczniki wspólne w karta.html.
        SIDE = "bok", _("photo on the side")
        WIDE = "szer", _("wide photo")

    class Color(models.TextChoices):
        LIGHT = "jasna", _("light")
        DARK = "ciemna", _("dark")

    # Zmiana któregoś z tych pól albo kadrów (`CardPhoto`) zmienia wydruk, patrz `save_version`.
    LOOK = ("layout", "color", "title", "text", "occasion")

    name = models.CharField(_("name in the panel"), max_length=60)
    layout = models.CharField(
        _("layout"), max_length=10, choices=Layout.choices, default=Layout.SIDE
    )
    color = models.CharField(
        _("color"), max_length=10, choices=Color.choices, default=Color.LIGHT
    )
    title = models.CharField(
        _("title"), max_length=60, blank=True, help_text=_("Empty: the title of the occasion.")
    )
    text = models.CharField(
        _("text"), max_length=200, blank=True,
        help_text=_("Shown when there are no wishes. Empty: the text of the occasion."),
    )
    occasion = models.CharField(
        _("occasion"), max_length=10, choices=Voucher.Occasion.choices,
        default=Voucher.Occasion.ANY,
        help_text=_("“Any occasion” fits every voucher, the others only their own."),
    )
    for_sale = models.BooleanField(_("for sale on the site"), default=False)
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    # Poprzednia wersja sprzedanej karty: tylko do wydruków.
    archived = models.BooleanField(default=False, editable=False)

    class Meta:
        ordering = ["order", "pk"]
        verbose_name = _("voucher card")
        verbose_name_plural = _("voucher cards")

    def __str__(self):
        return self.name

    @property
    def pictures(self):
        """Kadry po kolei; nowa karta ma jeden pusty, żeby podgląd miał co pokazać."""
        return self.photos.all() if self.pk else [CardPhoto()]

    @property
    def credits(self):
        """Źródła zdjęć; każde raz, choćby zdjęć z nieba było kilka."""
        return "\n".join(dict.fromkeys(p.photo.credits for p in self.pictures if p.photo.credits))

    @property
    def sample(self):
        """Voucher na podgląd w panelu."""
        return Voucher(
            minutes=Voucher.FIXED_MINUTES.get(self.occasion, 10), occasion=self.occasion,
            code="EWCARDK4", recipient="Zosia", wishes="Leć wysoko!\nBabcia i dziadek",
            design=Voucher.Design.OWN, own_card=self,
        )

    def save_version(self, photos):
        """Zapis z panelu. Wygląd karty, z którą wystawiono voucher, zostaje przy nim: zmiana
        tworzy nową kartę, a stara znika z wyboru. `photos` to niezapisane `CardPhoto` po kolei."""
        with transaction.atomic():
            # Blokada wiersza: voucher wystawiany w tej samej chwili czeka na wynik.
            old = VoucherCard.objects.select_for_update().filter(pk=self.pk).first()
            # Ktoś w tym czasie zapisał nową wersję: ta zostaje w archiwum.
            self.archived = bool(old and old.archived)
            same = old and [p.frame for p in old.photos.all()] == [p.frame for p in photos]
            if same and all(getattr(old, f) == getattr(self, f) for f in self.LOOK):
                return self.save()
            if old and old.vouchers.exists():
                VoucherCard.objects.filter(pk=old.pk).update(archived=True, for_sale=False)
                self.pk, self._state.adding, self.archived = None, True, False
            self.save()
            self.photos.all().delete()
            for place, photo in enumerate(photos):
                photo.card, photo.place = self, place
            CardPhoto.objects.bulk_create(photos)


class CardPhoto(models.Model):
    """Kadr na karcie: zdjęcie i jego fragment. Dzisiejsze układy mają po jednym."""

    card = models.ForeignKey(VoucherCard, models.CASCADE, related_name="photos")
    photo = models.ForeignKey(VoucherPhoto, models.PROTECT, verbose_name=_("photo"))
    place = models.PositiveSmallIntegerField(default=0)
    # W procentach: która część zdjęcia i jak blisko (100 = zdjęcie dokładnie wypełnia swoje pole).
    x = models.PositiveSmallIntegerField(
        _("left – right"), default=50, validators=[MaxValueValidator(100)]
    )
    y = models.PositiveSmallIntegerField(
        _("up – down"), default=50, validators=[MaxValueValidator(100)]
    )
    zoom = models.PositiveSmallIntegerField(
        _("closer"), default=100, validators=[MinValueValidator(100), MaxValueValidator(300)]
    )

    class Meta:
        ordering = ["place"]

    def __str__(self):
        return str(self.photo)

    @property
    def frame(self):
        return self.photo_id, self.x, self.y, self.zoom


class SocialPost(models.Model):
    """Rozpiska na social media: co zaplanowane, co gotowe do wrzucenia i co już opublikowane."""

    class Status(models.TextChoices):
        PLANNED = "planned", _("planned")
        READY = "ready", _("ready to publish")
        PUBLISHED = "published", _("published")

    class Kind(models.TextChoices):
        REEL = "reel", _("reel")
        POST = "post", _("post")
        STORY = "story", _("story")

    title = models.CharField(_("title"), max_length=160)
    kind = models.CharField(_("type"), max_length=10, choices=Kind.choices, default=Kind.REEL)
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.PLANNED
    )
    # Kolejność w planie; data publikacji dochodzi, gdy jest ustalona.
    number = models.PositiveSmallIntegerField(_("number"), default=0)
    date = models.DateField(_("publication date"), null=True, blank=True)
    note = models.TextField(_("note"), blank=True)
    instagram = models.URLField(_("Instagram link"), blank=True)
    tiktok = models.URLField(_("TikTok link"), blank=True)

    class Meta:
        ordering = ["number", "pk"]
        verbose_name = _("social media post")
        verbose_name_plural = _("social media posts")

    def __str__(self):
        return self.title


class ReelFlight(models.Model):
    """Rekord z biblioteki Laba, z którego powstanie rolka (`reels.py`)."""

    post = models.ForeignKey(SocialPost, on_delete=models.CASCADE, related_name="flights")
    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveBigIntegerField()
    target = GenericForeignKey()

    class Meta:
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(
            fields=["post", "content_type", "object_id"], name="one_flight_once_per_reel",
        )]
        indexes = [models.Index(fields=["content_type", "object_id"])]

    def __str__(self):
        return f"{self.post}: {self.target}"
