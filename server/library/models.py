"""
Pozycje i tory w bazie.

`data` trzyma KOMPLETNY obiekt w postaci, jaką produkuje `poseToJSON` po
stronie klienta — razem z zerami. Rozbicie stawów na tabele relacyjne nic nie
kupuje, a kosztowałoby migrację przy każdej zmianie rigu.

`slug`, `name`, `category` i `label` to kopie do zapytań i panelu admina.
Kopia potrafi się rozjechać z oryginałem, więc `save()` przy każdym zapisie
nadpisuje nimi zawartość `data` — kierunek jest jeden i zawsze ten sam.
"""
from django.conf import settings
from django.db import models
from django.utils.text import slugify

from .validate import validate_clip, validate_formation, validate_pose

# Django slugify robi NFKD i wyrzuca to, czego nie umie rozłożyć na ASCII.
# Wszystkie polskie znaki poza "ł" mają dekompozycję, więc przechodzą — a "ł"
# WYPADA CAŁKIEM: "Głowa w dół" -> "gowa-w-do", "Łokieć" -> "okiec". Slug ląduje
# w URL-u i jest kluczem obcym w torach, więc podmieniamy jawnie, zamiast liczyć
# na to, co Unicode akurat potrafi rozłożyć.
POLISH_ASCII = str.maketrans("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ", "acelnoszzACELNOSZZ")


def polish_to_ascii(text):
    """Polskie znaki na ich odpowiedniki ASCII: ł->l, ó->o, ż->z."""
    return text.translate(POLISH_ASCII)


def unique_slug(model, name, author, name_field="name"):
    """
    Slug wolny dla tego autora.

    Reguła: wolny -> bierzemy; zajęty przez WŁASNY rekord -> bierzemy (zapis pod
    tą samą nazwą nadpisuje własną pracę, jak dotąd w localStorage); zajęty
    przez CUDZY -> doklejamy -2, -3, ...

    Dzięki temu `poseId` w torze zostaje jednym, globalnie jednoznacznym
    stringiem i schemat toru nie musi znać autora.

    Najpierw szukamy WŁASNEGO rekordu PO NAZWIE, nie po świeżo policzonym
    slugu — bo rekordy zasiane komendami import_poses/import_clips dostają
    slug wprost z id wzorca ("back-neutral"), a slugify("Neutral Back") daje
    "neutral-back" (odwrócona kolejność słów). Bez tego wyszukania KAŻDY
    zapis pod wyświetlaną nazwą bazowej pozycji mijałby się z oryginałem i
    tworzył osierocony duplikat zamiast go nadpisać — dokładnie to, co się
    stało w bazie (poprawka kodu tego nie cofnie, istniejące duplikaty trzeba
    posprzątać ręcznie, patrz docs/handoff.md).
    """
    existing = (
        model.objects.filter(author=author, **{name_field: name})
        .values_list("slug", flat=True)
        .first()
    )
    if existing:
        return existing

    # Obcięte do 110: `SlugField(max_length=120)` plus dorzucany sufiks "-10"
    # (do dwóch cyfr włącznie przy realistycznej liczbie kolizji) mieści się w
    # 120 tylko wtedy, gdy baza zostawia mu miejsce. SQLite tego nie
    # pilnuje, Postgres — cel migracji — już tak.
    base = slugify(polish_to_ascii(name))[:110] or "unnamed"
    candidate, n = base, 1
    while True:
        owner = model.objects.filter(slug=candidate).values_list("author_id", flat=True).first()
        if owner is None or owner == author.pk:
            return candidate
        n += 1
        candidate = f"{base}-{n}"


class Record(models.Model):
    slug = models.SlugField(max_length=120, unique=True)
    data = models.JSONField()
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    published = models.BooleanField(default=False, verbose_name="publicly visible")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["slug"]

    def __str__(self):
        return self.slug

    def save(self, *args, **kwargs):
        # Walidacja w `save()`, nie tylko w serializerze: panel admina i shell
        # zapisują z pominięciem DRF, a zła nazwa stawu ma być odrzucona wszędzie.
        self.clean()
        super().save(*args, **kwargs)


class Pose(Record):
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=20)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "name": self.name, "category": self.category}
        validate_pose(self.data)


class Clip(Record):
    label = models.CharField(max_length=120, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_clip(self.data)


class Formation(Record):
    label = models.CharField(max_length=120, blank=True)

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_formation(self.data)
