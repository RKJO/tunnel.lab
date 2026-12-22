import www.models
from django.db import migrations, models


def mark_shop_orders(apps, schema_editor):
    """Dotychczasowe zamówienia ze sklepu poznaje się po notatce, którą sklep sam wpisywał."""
    apps.get_model("www", "Voucher").objects.filter(
        note__contains="Zamówienie ze strony"
    ).update(ordered_online=True)


class Migration(migrations.Migration):

    dependencies = [
        ('www', '0013_like_names'),
    ]

    operations = [
        migrations.AddField(
            model_name='voucher',
            name='ordered_online',
            field=models.BooleanField(default=False, editable=False),
        ),
        migrations.RunPython(mark_shop_orders, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='voucher',
            name='status',
            field=models.CharField(choices=[('unpaid', 'inactive'), ('active', 'active'), ('booked', 'booked'), ('used', 'used'), ('cancelled', 'cancelled')], default='active', max_length=10, verbose_name='status'),
        ),
        migrations.AlterField(
            model_name='voucher',
            name='valid_until',
            field=models.DateField(default=www.models.default_valid_until, verbose_name='valid until'),
        ),
    ]
