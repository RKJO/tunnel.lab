from django.contrib.auth.management import create_permissions
from django.db import migrations


def add_editor(apps, schema_editor):
    # Uprawnienia powstają zwykle dopiero w post_migrate — na świeżej bazie zakładamy je tu.
    library = apps.get_app_config("library")
    library.models_module = True
    create_permissions(library, apps=apps, verbosity=0)
    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    group, _ = Group.objects.get_or_create(name="library-editor")
    group.permissions.set(Permission.objects.filter(content_type__app_label="library"))


class Migration(migrations.Migration):
    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
        ("contenttypes", "0002_remove_content_type_name"),
        ("library", "0010_verbose_names"),
    ]

    operations = [migrations.RunPython(add_editor, migrations.RunPython.noop)]
