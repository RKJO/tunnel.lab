from django.contrib.auth.management import create_permissions
from django.db import migrations


def add_pool(apps, schema_editor):
    """
    Redaktor biblioteki dostaje Pule jak resztę biblioteki: 0001 nadała prawa modelom, które wtedy
    istniały. `add`, nie `set` — prawa, które admin grupie świadomie odebrał, zostają odebrane.
    """
    library = apps.get_app_config("library")
    library.models_module = True
    create_permissions(library, apps=apps, verbosity=0)
    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    group = Group.objects.filter(name="library-editor").first()
    if group:
        group.permissions.add(
            *Permission.objects.filter(content_type__app_label="library", content_type__model="pool")
        )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_library_editor"),
        ("library", "0011_pool"),
    ]

    operations = [migrations.RunPython(add_pool, migrations.RunPython.noop)]
