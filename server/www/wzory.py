"""Wzory vouchera do wyboru w sklepie, na stronie kupującego i w panelu: karty z panelu (klucz
„k5” to karta numer 5) i wbudowane (klucz to `Voucher.design`)."""

from django import forms

from .models import DESIGNS, NEW_CARDS, Voucher, VoucherCard


def picks(cards, designs, keep=None):
    """Klucz → (napis, pola vouchera), po kolei. `keep` to voucher, którego wzór zostaje do
    wyboru, choć nowe vouchery już go nie dostają."""
    found = {
        f"k{c.pk}": (c.name, {"design": Voucher.Design.OWN, "own_card": c})
        for c in cards.filter(archived=False).prefetch_related("photos__photo")
    }
    # Nowe karty przed starszymi: tylko one drukują imię i życzenia.
    for design, label in sorted(DESIGNS, key=lambda d: d[0] not in NEW_CARDS):
        if design in designs:
            found[design] = (label, {"design": design, "own_card": None})
    if keep and keep.key not in found:
        label = f"{keep.own_card} (obecna)" if keep.panel_card else keep.get_design_display()
        found = {keep.key: (label, {"design": keep.design, "own_card": keep.panel_card})} | found
    return found


def shop_picks(shop, keep=None):
    return picks(VoucherCard.objects.filter(for_sale=True), shop.designs, keep)


def fits(look, occasion):
    card = look["own_card"]
    return not card or card.occasion in (Voucher.Occasion.ANY, occasion)


class DesignMixin:
    """Formularz vouchera w panelu: lista wzorów razem z kartami z panelu."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        keep = self.instance if self.instance.pk else None
        self.picks = picks(VoucherCard.objects.all(), dict(DESIGNS), keep)
        if "design" not in self.fields:
            return  # sam podgląd
        if keep:
            self.initial["design"] = keep.key
            # Kupujący mógł zmienić kartę, gdy ten ekran był otwarty: nieruszony wzór to ten
            # z bazy, a nie sprzed zmiany.
            seen = self.data.get(self.add_initial_prefix("design"))
            if seen and seen == self.data.get(self.add_prefix("design")):
                self.picks[seen] = self.picks[keep.key]
        self.fields["design"].choices = [(key, name) for key, (name, _) in self.picks.items()]

    def clean(self):
        data = super().clean() or self.cleaned_data
        if data.get("design") in self.picks:
            look = self.picks[data["design"]][1]
            if data.get("occasion") and not fits(look, data["occasion"]):
                raise forms.ValidationError({"design": WRONG_OCCASION})
            data["design"], self.instance.own_card = look["design"], look["own_card"]
        return data


WRONG_OCCASION = "Ta karta jest na inną okazję. Wybierz inny wzór."
