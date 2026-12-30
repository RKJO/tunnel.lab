from django.db import migrations

# Trzynaście rolek z docs/social/README.md, żeby rozpiska nie zaczynała się od pustej strony.
REELS = (
    (1, 'Cztery pozycje',
     'Tydzień 1, 14 s. Masz wszystko: nagranie ekranu z playera, obracasz postać palcem.'),
    (2, 'Carving head down',
     'Tydzień 1, 14 s. Tor jest w bibliotece. Eksport wideo ze studia.'),
    (3, 'Belly: przód i tył',
     'Tydzień 2, 14 s. Tor zrobi skrypt. Lot 3 tylko dla kontroli.'),
    (4, 'Belly: na boki',
     'Tydzień 2, 15 s. Lot 4 z rozpiski i kopia Toru z błędem.'),
    (5, 'Belly: góra i dół',
     'Tydzień 3, 14 s. Tor zrobi skrypt. Lot 6 tylko dla kontroli.'),
    (6, 'Belly: obroty',
     'Tydzień 3, 14 s. Tor zrobi skrypt. Lot 5 tylko dla kontroli.'),
    (7, 'Przed kursem AFF',
     'Tydzień 4, 15 s. Lot 8 z rozpiski. Sceneria Niebo jest w studiu.'),
    (8, 'Z brzucha na plecy',
     'Tydzień 4, 14 s. Lot 9 z rozpiski, w zwolnionym tempie.'),
    (9, 'Head up',
     'Tydzień 5, 15 s. Loty 20 i 21 z rozpiski.'),
    (10, 'Snake: film i Lab',
     'Tydzień 5, 17 s. Film S-1 z 23.12 już masz, narzędzie do Toru jest w repo.'),
    (11, 'Layout i tranzycja',
     'Tydzień 6, 14 s. Loty 48 i 36, połączone w Sekwencję.'),
    (12, 'Od brzucha do head down',
     'Tydzień 6, 15 s. Loty 9, 32 i 34, połączone w Sekwencję.'),
    (13, 'Runda Dynamic 2-way',
     'Tydzień 7, 20 s. Snake z 23.12, loty 60 i 68. Tory drugiej osoby rozrysuję.'),
)


def add(apps, schema_editor):
    SocialPost = apps.get_model("www", "SocialPost")
    SocialPost.objects.bulk_create(SocialPost(number=n, title=t, note=note) for n, t, note in REELS)


class Migration(migrations.Migration):
    dependencies = [("www", "0027_socialpost")]
    operations = [migrations.RunPython(add, migrations.RunPython.noop)]
