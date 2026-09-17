"""
`keys` w zapisanych torach staje się `waypoints`.

Nazwa „klatka" (ang. key/keyframe) myliła się z klatką piersiową — w aplikacji
o ułożeniu ciała to zła nazwa. Instruktor używa terminu z nawigacji:
**waypoint**. Zmiana idzie przez cały łańcuch: generator schematu, schemat,
walidację, silnik i UI.

Cięcie jest twarde: klient zna WYŁĄCZNIE nowy kształt, nie czyta starego.
Rekord, który ominie tę migrację, odrzuci walidacja. Dlatego migracja jest
odwracalna — `reverse_code` zwraca dane do `keys`, gdyby trzeba było wrócić do
poprzedniej wersji aplikacji.
"""

from django.db import migrations


def _rename(field_from, field_to):
    def run(apps, schema_editor):
        Clip = apps.get_model("library", "Clip")
        for clip in Clip.objects.all():
            if field_from not in clip.data:
                continue
            # Kolejność kluczy w JSON-ie nie ma znaczenia dla walidacji, ale
            # odtwarzamy ją, żeby diff zapisanego toru dało się czytać.
            clip.data = {
                (field_to if k == field_from else k): v for k, v in clip.data.items()
            }
            # Bez `updated`: migracja nie jest edycją treści przez instruktora
            # i nie ma prawa udawać, że ktoś ten tor dzisiaj ruszał.
            clip.save(update_fields=["data"])

    return run


class Migration(migrations.Migration):
    dependencies = [("library", "0004_split_spine_segments")]
    operations = [
        migrations.RunPython(_rename("keys", "waypoints"), _rename("waypoints", "keys"))
    ]
