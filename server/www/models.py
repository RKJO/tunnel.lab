"""
Dane strony `made4.pl`: zgłoszenia z formularza „Kiedy lecimy?”.

Zgłoszenie to NIE rezerwacja (docs/kiedy-lecimy-flyspot.md): klient i tak wysyła wiadomość na
WhatsAppie, a zapis w bazie służy liście w adminie i temu, żeby było widać, skąd przyszedł.
"""
from django.db import models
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
