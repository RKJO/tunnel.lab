from pathlib import Path
from uuid import uuid4

from django.core.files.base import ContentFile
from django.db import migrations

# Karty na start z okładek pozycji (kopia pliku), poza sprzedażą. Bez okładki karty nie ma.
CARDS = (
    ("belly-neutral", "Belly", "jasna"),
    ("sit-neutral", "Sit", "ciemna"),
    ("head-down-neutral", "Head down", "jasna"),
)


def add_cards(apps, schema_editor):
    Pose = apps.get_model("library", "Pose")
    Card, CardPhoto, Photo = (
        apps.get_model("www", name) for name in ("VoucherCard", "CardPhoto", "VoucherPhoto")
    )
    for order, (slug, name, color) in enumerate(CARDS):
        pose = Pose.objects.filter(slug=slug).exclude(cover="").first()
        if pose is None or not pose.cover.storage.exists(pose.cover.name):
            continue
        photo = Photo(name=name)
        with pose.cover.open() as file:
            photo.file.save(f"{uuid4().hex}{Path(pose.cover.name).suffix}", ContentFile(file.read()))
        card = Card.objects.create(name=name, color=color, order=order)
        CardPhoto.objects.create(card=card, photo=photo)


class Migration(migrations.Migration):

    dependencies = [
        ("library", "0016_cues_chest"),
        ("www", "0024_voucher_card"),
    ]

    operations = [migrations.RunPython(add_cards, migrations.RunPython.noop)]
