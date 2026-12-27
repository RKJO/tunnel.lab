from django.db import migrations

# Rename „klatka” → „waypoint” (88a0b1f) objął też klatkę piersiową w opisach pozycji. Import
# katalogu idzie tylko do pustej bazy (remote-deploy.sh), więc poprawka w src/poses tu nie dojdzie.
CUES = {
    "Łuk w plecach — biodra najniżej, waypoint i kolana wyżej.":
        "Łuk w plecach — biodra najniżej, klatka i kolana wyżej.",
    "Broda lekko do waypointu, nie odchylaj głowy do tyłu.":
        "Broda lekko do klatki, nie odchylaj głowy do tyłu.",
    "Waypoint otwarta, nie garb się do przodu.":
        "Klatka otwarta, nie garb się do przodu.",
}


def fix_cues(apps, schema_editor):
    """Tylko te trzy zdania, także w kopiach pozycji; `.update()` nie rusza `updated`."""
    Pose = apps.get_model("library", "Pose")
    for pose in Pose.objects.all():
        cues = pose.data.get("cues") or []
        fixed = [CUES.get(cue, cue) for cue in cues]
        if fixed != cues:
            Pose.objects.filter(pk=pose.pk).update(data={**pose.data, "cues": fixed})


class Migration(migrations.Migration):

    dependencies = [
        ("library", "0015_author_protect"),
    ]

    operations = [
        migrations.RunPython(fix_cues, migrations.RunPython.noop),
    ]
