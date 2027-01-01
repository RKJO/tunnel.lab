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
from django.contrib.contenttypes.fields import GenericForeignKey, GenericRelation
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator
from django.db import models, transaction
from django.utils.text import slugify
from django.utils.translation import gettext_lazy as _

from .validate import (
    validate_clip,
    validate_formation,
    validate_pool,
    validate_pose,
    validate_sequence,
)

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


# Odczyt starych kategorii jako orientacji — lustro `orientationOf` w src/poses/schema.js.
LEGACY_ORIENTATION = {"sit": "head-up", "dynamic": "belly"}


class Discipline(models.Model):
    """Dział treści (docs/plan.md, punkt 1): słownik całej apki, bez autora."""

    slug = models.SlugField(_("slug"), max_length=40, unique=True)
    name = models.CharField(_("name"), max_length=80)
    order = models.PositiveSmallIntegerField(_("order"), default=0)

    class Meta:
        ordering = ["order", "slug"]
        verbose_name = _("discipline")
        verbose_name_plural = _("disciplines")

    def __str__(self):
        return self.name


class Pool(models.Model):
    """
    Pula (spec 2026-10-02, etap B): ręcznie wybrany zbiór kodów Figur w grupach, źródło losowania
    rund. Słownik całej apki jak Discipline — bez autora, edycja w adminie (D2). Po KODZIE, nie po
    slugu: ta sama Pula obsługuje D2W i D4W (Figura do rundy = para kod + liczba flyerów).
    Kolejność losowania (Snake → Vertical → Mixer) jest w kodzie frontu — `jsonb` nie trzyma
    kolejności kluczy obiektu (D3).
    """

    slug = models.SlugField(_("slug"), max_length=40, unique=True)
    name = models.CharField(_("name"), max_length=80)
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    counts = models.JSONField(_("flyers"))
    groups = models.JSONField(_("groups"))

    class Meta:
        ordering = ["order", "slug"]
        verbose_name = _("pool")
        verbose_name_plural = _("pools")

    def __str__(self):
        return self.name

    def clean(self):
        # Admin woła clean() przed zapisem: zły JSON wraca jako błąd formularza, nie jako Pula,
        # na której wywróci się generator (D16).
        validate_pool({"counts": self.counts, "groups": self.groups})


# Orientacje, które może mieć kategoria — `ORIENTATIONS` z src/poses/schema.js. `side` od Taska 12:
# jego lustro w starej `category` to `belly` (LEGACY_CATEGORY).
KIND_ORIENTATIONS = ["belly", "back", "head-up", "head-down", "side", "door"]
# Orientacja → wartość ze starej listy CATEGORIES (stary front po rollbacku czyta tylko ją).
# Odwrotność LEGACY_ORIENTATION; lustro `legacyCategory` w src/poses/schema.js.
LEGACY_CATEGORY = {"head-up": "sit", "side": "belly"}


def legacy_category(orientation):
    return LEGACY_CATEGORY.get(orientation, orientation)


def pose_orientation(kind, data, category):
    """
    Orientacja Pozycji (Task 12): kategoria z admina wygrywa (KT5), potem `data.orientation`
    (nowy front, zrzut katalogu), na końcu stara `category` przez alias (stary front, kopia
    awaryjna sprzed Taska 12).
    """
    if kind is not None:
        return kind.orientation
    raw = data.get("orientation") or category
    # Nie-tekst (lista, obiekt z JSON-a) nie jest kluczem słownika — pusta orientacja, którą
    # odrzuci walidacja schematu (400 w API, błąd formularza w adminie), zamiast TypeError (500).
    if not isinstance(raw, str):
        return ""
    return LEGACY_ORIENTATION.get(raw, raw)


class PoseKind(models.Model):
    """
    Kategoria Pozycji z panelu admina (pasek v2, KT1). `orientation` to fizyka: jedna z
    orientacji, które zna front (`ORIENTATIONS` w src/poses/schema.js).
    """

    slug = models.SlugField(_("slug"), max_length=40, unique=True)
    name = models.CharField(_("name"), max_length=40)
    orientation = models.CharField(
        _("orientation"), max_length=20, choices=[(o, o) for o in KIND_ORIENTATIONS]
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)

    class Meta:
        ordering = ["order", "slug"]
        verbose_name = _("pose kind")
        verbose_name_plural = _("pose kinds")

    def __str__(self):
        return self.name


class Record(models.Model):
    slug = models.SlugField(_("slug"), max_length=120, unique=True)
    data = models.JSONField(_("data"))
    # PROTECT: usunięcie konta (np. „Szkice z filmu”) nie może zabrać jego rekordów — admin
    # pokaże, co trzeba najpierw przenieść albo usunąć.
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, verbose_name=_("author")
    )
    published = models.BooleanField(default=False, verbose_name=_("visible to everyone"))
    # Karuzela „Zobacz w 3D” na made4.pl (www/home.py): tylko opublikowane, po `home_order`.
    # `db_default` jak przy Pose.locked — INSERT ze starego kodu po rollbacku.
    on_home = models.BooleanField(
        default=False, db_default=False, verbose_name=_("on the home page")
    )
    home_order = models.PositiveSmallIntegerField(
        default=0, db_default=0, verbose_name=_("home page order")
    )
    # Kadr ze studia (tryb „Okładka”) albo wgrany w adminie; też og:image linku do playera.
    cover = models.FileField(
        _("cover"), upload_to="covers/", blank=True, default="", db_default=""
    )
    # Przegląd właściciela (30.12.2026): zatwierdzony ma zostać taki, jaki jest, „do poprawy” czeka
    # na zmianę, a bez jednego i drugiego jest do przejrzenia. To nie publikacja: gość dalej go nie
    # widzi. Zmiana ruchu albo ułożenia cofa rekord do przejrzenia (`save`).
    approved = models.DateTimeField(_("approved"), null=True, blank=True)
    needs_fix = models.BooleanField(_("needs fixing"), default=False, db_default=False)
    # Znikają razem z rekordem: uwagi, rysunki i przypięcia do rolek (`www/reels.py`).
    notes = GenericRelation("library.Note")
    drawings = GenericRelation("library.Drawing")
    reels = GenericRelation("www.ReelFlight")
    created = models.DateTimeField(_("created"), auto_now_add=True)
    updated = models.DateTimeField(_("changed"), auto_now=True)

    class Meta:
        abstract = True
        ordering = ["slug"]

    # Kolumny-kopie liczone w clean() z `data`. update_or_create (upsert w API)
    # zapisuje tylko pola z `defaults` — bez tej listy kopie zostawałyby stare.
    derived = ()

    def __str__(self):
        return self.slug

    def save(self, *args, **kwargs):
        # Walidacja w `save()`, nie tylko w serializerze: panel admina i shell
        # zapisują z pominięciem DRF, a zła nazwa stawu ma być odrzucona wszędzie.
        was_published = self.stored_published()
        self.clean()
        reviewed = ()
        if (self.approved or self.needs_fix) and self.changed():
            self.approved, self.needs_fix = None, False
            reviewed = ("approved", "needs_fix")
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = {*kwargs["update_fields"], *self.derived, *reviewed}
        # Kaskada może się wywrócić na zasadzie publikacji Toru — wtedy nic nie zostaje zapisane.
        with transaction.atomic():
            super().save(*args, **kwargs)
            # Kaskada tylko w górę i tylko w chwili publikacji (D11 w planie strony): oglądający
            # dostaje z API wyłącznie opublikowane rekordy, więc Figura bez opublikowanego Toru
            # odtworzyłaby się pusta. Późniejsze zapisy nie wracają publikacji, którą autor cofnął.
            # Zapis zależności przez jej własne `save` niesie kaskadę dalej (Figura → Tor).
            if self.published and not was_published:
                for dependency in self.dependencies():
                    dependency.published = True
                    dependency.save(update_fields=["published"])
            if was_published and not self.published:
                self.withdrawn()

    def changed(self):
        """Czy zapis zmienia sam ruch albo ułożenie; nowa nazwa, kategoria i opis to nie zmiana."""
        stored = type(self).objects.filter(pk=self.pk).values_list("data", flat=True).first()
        return stored is not None and substance(stored) != substance(self.data)

    def stored_published(self):
        stored = type(self).objects.filter(pk=self.pk, published=True)
        return self.pk is not None and stored.exists()

    def withdrawn(self):
        """Publikację cofnięto — schowaj to, co bez tego rekordu nie odtworzy się u oglądającego."""

    def check_dependencies(self):
        """
        Publikacja wciągnie zależności — ich zasady (Tor: opublikowane Pozycje) mają się pokazać
        w formularzu admina jako błąd pola, a nie wywrócić zapis w połowie kaskady.
        """
        if self.published and not self.stored_published():
            for dependency in self.dependencies():
                dependency.published = True
                dependency.clean()

    def dependencies(self):
        """Nieopublikowane rekordy, bez których ten nie odtworzy się u oglądającego."""
        return []


def substance(data):
    labels = ("id", "name", "label", "category", "orientation", "group", "code", "meta")
    return {key: value for key, value in data.items() if key not in labels}


def _pose_slugs(clip_data):
    return {w["poseId"] for w in clip_data.get("waypoints", []) if w.get("poseId")}


def _clip_slugs(formation_data):
    return {s["clipId"] for s in formation_data.get("flyers", []) if s.get("clipId")}


class Pose(Record):
    name = models.CharField(_("name"), max_length=120)
    category = models.CharField(_("legacy category"), max_length=20)
    # Kopia do filtrów i admina; źródło prawdy to `data.orientation` (Task 12). `db_default`, bo
    # stary kod po rollbacku robi INSERT bez tej kolumny (Django `default` jest tylko po stronie
    # Pythona).
    orientation = models.CharField(
        _("orientation"), max_length=20, blank=True, default="", db_default="", editable=False
    )
    # Kategoria z panelu (KT4). Poza `data`: stary kod po rollbacku tej kolumny nie zna
    # (INSERT bez niej daje NULL), a `data.category` zostaje na starej liście (KT5).
    kind = models.ForeignKey(
        PoseKind,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="poses",
        verbose_name=_("kind"),
        help_text=_(
            "Also sets the legacy category and the orientation (physics). Empty = a pose "
            "from before v2."
        ),
    )
    # Blokada z admina: takiej Pozycji nie usunie nikt z aplikacji, także autor i superuser.
    # `db_default` z tego samego powodu co przy `orientation` (INSERT ze starego kodu po rollbacku).
    locked = models.BooleanField(
        default=False, db_default=False, verbose_name=_("locked against deletion")
    )
    # Ręczna kolejność w kategorii (właściciel 2026-10-13): 1, 2, 3… ustawia `reorder` w API;
    # 0 = nieustawiona, taka Pozycja stoi za ułożonymi (front sortuje stabilnie). `db_default`
    # z tego samego powodu co przy `locked` (INSERT ze starego kodu po rollbacku).
    order = models.PositiveIntegerField(_("order"), default=0, db_default=0)
    derived = ("orientation", "category", "data")

    class Meta(Record.Meta):
        verbose_name = _("pose")
        verbose_name_plural = _("poses")

    def clean(self):
        self.orientation = pose_orientation(self.kind, self.data, self.category)
        # Stara `category` to już tylko lustro orientacji na starej liście (spec, „Wdrożenie”
        # pkt 3): stary kod po rollbacku wczyta i zapisze każdą Pozycję. `dynamic` → `belly`.
        self.category = legacy_category(self.orientation)
        self.data = {
            **self.data,
            "id": self.slug,
            "name": self.name,
            "category": self.category,
            "orientation": self.orientation,
        }
        validate_pose(self.data)

    def withdrawn(self):
        # Tor żyje tylko na opublikowanych Pozycjach (właściciel 25.10): chowa się razem z nimi.
        # ponytail: przegląd wszystkich opublikowanych Torów w Pythonie; zapytanie po JSON-ie, gdy
        # Torów będą tysiące.
        for clip in Clip.objects.filter(published=True):
            if self.slug in _pose_slugs(clip.data):
                clip.published = False
                clip.save(update_fields=["published", "updated"])


class Clip(Record):
    label = models.CharField(_("name"), max_length=120, blank=True)

    class Meta(Record.Meta):
        verbose_name = _("track")
        verbose_name_plural = _("tracks")

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_clip(self.data)
        # Tor publikuje się tylko na opublikowanych Pozycjach (właściciel 25.10): nad Torem można
        # jeszcze pracować, a Pozycja ma być świadomie udostępniona, nie wciągnięta kaskadą.
        if self.published and not self.stored_published():
            hidden = Pose.objects.filter(slug__in=_pose_slugs(self.data), published=False)
            if names := ", ".join(pose.name for pose in hidden):
                raise ValidationError(
                    {"published": f"Najpierw opublikuj Pozycje tego Toru: {names}."}
                )

    def withdrawn(self):
        # Figura bez opublikowanego Toru odtworzyłaby się u oglądającego pusta — chowa się z nim.
        # ponytail: przegląd w Pythonie, jak w Pose.withdrawn.
        for figure in Formation.objects.filter(published=True):
            if self.slug in _clip_slugs(figure.data):
                figure.published = False
                figure.save(update_fields=["published", "updated"])


class Formation(Record):
    """Figura w UI (spec 2026-09-23): 1/2/4 flyerów na Torach, z `dt`. Tabela bez zmian."""

    label = models.CharField(_("name"), max_length=120, blank=True)
    # Kopie z `data` do admina i filtrów (patrz Pose.orientation — `db_default` z tego
    # samego powodu). Twarde walidacje czytają `data`, nie te kolumny.
    group = models.CharField(
        _("group"), max_length=20, default="free", db_default="free", editable=False
    )
    code = models.CharField(
        _("code"), max_length=20, blank=True, default="", db_default="", editable=False
    )
    count = models.PositiveSmallIntegerField(
        _("flyers"), default=1, db_default=1, editable=False
    )
    # ponytail: bez FK w bazie — stary kod po rollbacku nie zna tej tabeli i nie
    # umiałby usunąć Figury z dyscypliną. Osierocone wiersze są nieszkodliwe.
    disciplines = models.ManyToManyField(
        Discipline, blank=True, db_constraint=False, verbose_name=_("disciplines")
    )
    derived = ("group", "code", "count")

    class Meta(Record.Meta):
        verbose_name = _("figure")
        verbose_name_plural = _("figures")

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_formation(self.data)
        self.group = self.data.get("group", "free")
        self.code = self.data.get("code", "")
        self.count = self.data["count"]
        self.check_dependencies()

    def dependencies(self):
        return Clip.objects.filter(slug__in=_clip_slugs(self.data), published=False)

    def withdrawn(self):
        # Sekwencja bez opublikowanej Figury nie odtworzy się u oglądającego — chowa się z nią.
        hidden = Sequence.objects.filter(published=True, slug__in=sequences_using(self.slug))
        for sequence in hidden:
            sequence.published = False
            sequence.save(update_fields=["published", "updated"])


class Sequence(Record):
    """Sekwencja = Routine FAI: Figury po kolei, z położeniem każdego kroku."""

    label = models.CharField(_("name"), max_length=120, blank=True)
    count = models.PositiveSmallIntegerField(_("flyers"), default=1, editable=False)
    disciplines = models.ManyToManyField(
        Discipline, blank=True, db_constraint=False, verbose_name=_("disciplines")
    )
    derived = ("count",)

    class Meta(Record.Meta):
        verbose_name = _("sequence")
        verbose_name_plural = _("sequences")

    def clean(self):
        self.data = {**self.data, "id": self.slug, "label": self.label}
        validate_sequence(self.data)
        self.count = self.data["count"]
        self.check_dependencies()

    def dependencies(self):
        steps = self.data.get("steps", [])
        figures = {step["figure"] for step in steps if step.get("figure")}
        # Lokalne wersje torów w krokach (spec Sekwencji, ustalenie 10) też wskazują Pozycje.
        poses = {
            slug
            for step in steps
            for local in step.get("local", {}).values()
            for slug in _pose_slugs(local)
        }
        return [
            *Formation.objects.filter(slug__in=figures, published=False),
            *Pose.objects.filter(slug__in=poses, published=False),
        ]


class AddedDraft(models.Model):
    """Szkic z repo, który już raz wszedł do bazy (`add_drafts`): skasowany tu nie wraca."""

    file_id = models.CharField(max_length=120, unique=True)
    added = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.file_id


def sequences_using(figure_slug):
    """Slugi Sekwencji, które mają krok z tą Figurą."""
    # ponytail: przegląd w Pythonie, O(n) po Sekwencjach — jak przegląd torów
    # w PoseViewSet. Indeks po JSON, gdy Sekwencji będą setki.
    return [
        seq.slug
        for seq in Sequence.objects.all()
        if any(step.get("figure") == figure_slug for step in seq.data.get("steps", []))
    ]


class PlayerSettings(models.Model):
    """
    Ustawienia publicznego playera (app.made4.pl dla niezalogowanych): jeden wiersz w adminie
    (właściciel 25.10: „jedna tablica, zawsze dla publicznego playera”). Oglądający ich nie zmienia.
    """

    wind = models.PositiveSmallIntegerField(
        _("wind (%)"), default=35, validators=[MaxValueValidator(100)],
        help_text=_("Same scale as the Wind slider in the studio. 0 = no wind."),
    )

    class Meta:
        verbose_name = _("public player settings")
        verbose_name_plural = _("public player settings")

    def __str__(self):
        return str(self._meta.verbose_name)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]


class Drawing(models.Model):
    """
    Rysunek instruktora na zatrzymanej klatce lotu (`drawings.py`): strzałki, obroty i linie.
    Prywatny: widzi go tylko autor. Jeden na autora, rekord i moment.
    """

    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveBigIntegerField()
    target = GenericForeignKey()
    # Setne sekundy od startu lotu, całkowite, żeby ten sam moment był zawsze tym samym rysunkiem.
    # Sama Pozycja nie ma osi czasu: 0.
    moment = models.PositiveIntegerField(_("moment (1/100 s)"), default=0)
    camera = models.JSONField(_("camera"))
    items = models.JSONField(_("drawing"))
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+",
        verbose_name=_("author"),
    )
    created = models.DateTimeField(_("created"), auto_now_add=True)
    updated = models.DateTimeField(_("changed"), auto_now=True)

    class Meta:
        ordering = ["moment"]
        constraints = [
            models.UniqueConstraint(
                fields=["content_type", "object_id", "author", "moment"],
                name="one_drawing_per_moment",
            )
        ]
        verbose_name = _("drawing")
        verbose_name_plural = _("drawings")

    def __str__(self):
        return f"{self.moment / 100:.2f} s"


class Note(models.Model):
    """Uwaga do rekordu: co poprawić i w której sekundzie (`notes.py`). Goście jej nie widzą."""

    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.PositiveBigIntegerField()
    target = GenericForeignKey()
    text = models.TextField(_("text"), max_length=1000)
    # Puste przy samej Pozycji: nie ma osi czasu.
    t = models.FloatField(_("moment (s)"), null=True, blank=True)
    view = models.CharField(_("camera"), max_length=40, blank=True)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+",
        verbose_name=_("author"),
    )
    created = models.DateTimeField(_("created"), auto_now_add=True)
    done = models.DateTimeField(_("done"), null=True, blank=True)
    reply = models.TextField(_("reply"), max_length=1000, blank=True)

    class Meta:
        ordering = ["created", "pk"]
        indexes = [models.Index(fields=["content_type", "object_id"])]
        verbose_name = _("note")
        verbose_name_plural = _("notes")

    def __str__(self):
        return self.text[:60]
