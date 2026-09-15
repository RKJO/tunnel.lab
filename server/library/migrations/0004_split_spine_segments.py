"""
Jeden kąt `joints.spine.arch` (rozkładany wagą 0.4/0.35/0.25 po trzech kręgach,
patrz src/poses/joints.js) staje się trzema niezależnymi kątami —
`joints.spineLower/spineMid/spineUpper.arch` — bo instruktor poprosił o osobne
sterowanie dołem (efekt przodo-/tyłopochylenia miednicy) i górą (klatka
piersiowa) pleców, niezależnie od siebie.

Wartość dzielona proporcjonalnie do dawnej wagi, z resztą zaokrąglenia
świadomie odłożoną na `spineUpper` (najmniej wizualnie dominujący odcinek),
żeby suma trzech nowych kątów zawsze dokładnie równała się staremu —
sylwetka po migracji wygląda identycznie jak przed nią, co do stopnia.

Dotyczy tylko `arch` — `sideBend`/`twist` nigdy nie miały niezerowej wartości
w żadnej zapisanej pozycji (sprawdzone odczytem przed napisaniem tej migracji),
ale migracja obsługuje je też na wszelki wypadek, tą samą proporcją.

Nieodwracalna z natury, jak 0002: po podziale nie da się jednoznacznie odtworzyć
jednego wspólnego kąta z trzech niezależnie już wystrojonych przez instruktora.
"""
from django.db import migrations

# Dawna waga kręgów, patrz src/poses/joints.js (JOINT_TREE, przed tą zmianą).
_LOWER_WEIGHT = 0.4
_MID_WEIGHT = 0.35


def _split(value):
    """Dzieli jeden kąt na (lower, mid, upper) zachowując dokładną sumę."""
    lower = round(value * _LOWER_WEIGHT)
    mid = round(value * _MID_WEIGHT)
    upper = value - lower - mid
    return lower, mid, upper


def forwards(apps, schema_editor):
    Pose = apps.get_model("library", "Pose")

    for pose in Pose.objects.all():
        joints = (pose.data or {}).get("joints") or {}
        spine = joints.get("spine")
        if not spine:
            continue

        new_joints = {k: v for k, v in joints.items() if k != "spine"}
        for angle, value in spine.items():
            if not value:
                continue
            lower, mid, upper = _split(value)
            if lower:
                new_joints.setdefault("spineLower", {})[angle] = lower
            if mid:
                new_joints.setdefault("spineMid", {})[angle] = mid
            if upper:
                new_joints.setdefault("spineUpper", {})[angle] = upper

        pose.data = {**pose.data, "joints": new_joints}
        # Bez `updated`: migracja nie jest edycją treści przez instruktora.
        pose.save(update_fields=["data"])


class Migration(migrations.Migration):
    dependencies = [("library", "0003_formation")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
