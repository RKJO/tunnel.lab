"""
Puste `poseId` w zapisanych torach stają się jawną pozycją neutralną.

Znaczenie `poseId` zmieniło się: było „ta klatka", jest „od tej klatki w przód",
a brak wartości znaczy teraz „to samo, co wcześniej" zamiast „weź z panelu".
Bez tej migracji klatki, które autor zostawił puste jako fazę neutralną,
zaczęłyby ciągnąć poprzednią pozycję przez resztę przelotu.

Nieodwracalna z natury: po wypełnieniu nie da się odróżnić neutralnej wpisanej
tutaj od neutralnej wybranej ręcznie, więc cofnięcie skasowałoby cudzy wybór.
"""
from django.db import migrations

from library.backfill import fill_inherited_poses


def forwards(apps, schema_editor):
    Clip = apps.get_model("library", "Clip")
    Pose = apps.get_model("library", "Pose")
    category_of = dict(Pose.objects.values_list("slug", "category"))

    for clip in Clip.objects.all():
        keys = clip.data.get("keys", [])
        filled = fill_inherited_poses(keys, category_of)
        if filled != keys:
            clip.data = {**clip.data, "keys": filled}
            # Bez `updated`: migracja nie jest edycją treści przez instruktora
            # i nie ma prawa udawać, że ktoś ten tor dzisiaj ruszał.
            clip.save(update_fields=["data"])


class Migration(migrations.Migration):
    dependencies = [("library", "0001_initial")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
