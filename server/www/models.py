"""
Dane strony `made4.pl`: zgłoszenia z formularza „Kiedy lecimy?” i artykuły.

Zgłoszenie to NIE rezerwacja (docs/kiedy-lecimy-flyspot.md): klient i tak wysyła wiadomość na
WhatsAppie, a zapis w bazie służy liście w adminie i temu, żeby było widać, skąd przyszedł.
"""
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
