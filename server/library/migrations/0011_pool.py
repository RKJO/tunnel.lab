from django.db import migrations, models

OPEN = {
    "snake": ["S-1", "S-2", "S-3", "S-4", "S-5", "S-6"],
    "vertical": ["V-1", "V-2", "V-3", "V-4", "V-5", "V-6", "V-7", "V-8"],
    "mixer": ["M-1", "M-2", "M-3", "M-4", "M-5", "M-6", "M-7", "M-8", "M-9"],
}
INTERMEDIATE = {
    "snake": ["S-1", "S-3", "S-5"],
    "vertical": ["V-1", "V-3", "V-5", "V-7"],
    "mixer": ["M-1", "M-2", "M-6", "M-9"],
}
POOLS = [
    ("d2w-d4w", "D2W & D4W", 1, OPEN),
    ("d2w-d4w-intermediate", "D2W & D4W Intermediate", 2, INTERMEDIATE),
]


def seed(apps, schema_editor):
    """Pule z generatora dynamicflying.com (katalog §4). Solo — poza etapem B (spec, D1)."""
    Pool = apps.get_model("library", "Pool")
    for slug, name, order, groups in POOLS:
        Pool.objects.update_or_create(
            slug=slug,
            defaults={"name": name, "order": order, "counts": [2, 4], "groups": groups},
        )


class Migration(migrations.Migration):

    dependencies = [
        ("library", "0010_verbose_names"),
    ]

    operations = [
        migrations.CreateModel(
            name="Pool",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("slug", models.SlugField(max_length=40, unique=True, verbose_name="slug")),
                ("name", models.CharField(max_length=80, verbose_name="name")),
                ("order", models.PositiveSmallIntegerField(default=0, verbose_name="order")),
                ("counts", models.JSONField(verbose_name="flyers")),
                ("groups", models.JSONField(verbose_name="groups")),
            ],
            options={
                "verbose_name": "pool",
                "verbose_name_plural": "pools",
                "ordering": ["order", "slug"],
            },
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
