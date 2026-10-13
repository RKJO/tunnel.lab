from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('library', '0011_pool'),
    ]

    operations = [
        migrations.AddField(
            model_name='pose',
            name='order',
            field=models.PositiveIntegerField(db_default=0, default=0, verbose_name='order'),
        ),
    ]
