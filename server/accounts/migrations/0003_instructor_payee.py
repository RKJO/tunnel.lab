from django.db import migrations


def drop_payee(apps, schema_editor):
    """Wpłaty idą na konto sklepu, więc instruktor nie wpisuje już swoich danych do przelewu."""
    group = apps.get_model("auth", "Group").objects.filter(name="voucher-instructor").first()
    if group:
        group.permissions.remove(*group.permissions.filter(content_type__model="payee"))


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_editor_pool"),
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [migrations.RunPython(drop_payee, migrations.RunPython.noop)]
