import django.core.validators
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('www', '0023_voucher_kid_cards'),
    ]

    operations = [
        migrations.CreateModel(
            name='VoucherCard',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=60, verbose_name='name in the panel')),
                ('layout', models.CharField(choices=[('bok', 'photo on the side'), ('szer', 'wide photo')], default='bok', max_length=10, verbose_name='layout')),
                ('color', models.CharField(choices=[('jasna', 'light'), ('ciemna', 'dark')], default='jasna', max_length=10, verbose_name='color')),
                ('title', models.CharField(blank=True, help_text='Empty: the title of the occasion.', max_length=60, verbose_name='title')),
                ('text', models.CharField(blank=True, help_text='Shown when there are no wishes. Empty: the text of the occasion.', max_length=200, verbose_name='text')),
                ('occasion', models.CharField(choices=[('any', 'any occasion'), ('kid', 'for a child'), ('birthday', 'birthday'), ('aff', 'before an AFF course'), ('pair', 'for two')], default='any', help_text='“Any occasion” fits every voucher, the others only their own.', max_length=10, verbose_name='occasion')),
                ('for_sale', models.BooleanField(default=False, verbose_name='for sale on the site')),
                ('order', models.PositiveSmallIntegerField(default=0, verbose_name='order')),
                ('archived', models.BooleanField(default=False, editable=False)),
            ],
            options={
                'verbose_name': 'voucher card',
                'verbose_name_plural': 'voucher cards',
                'ordering': ['order', 'pk'],
            },
        ),
        migrations.AlterField(
            model_name='voucher',
            name='design',
            field=models.CharField(choices=[('f', 'red'), ('b', 'silver'), ('fd', 'kids'), ('bombka', 'Christmas: bauble'), ('wstazka', 'Christmas: ribbon'), ('choinka', 'Christmas: tree'), ('kadr', 'full image'), ('tor', 'flight line'), ('warkocze', 'superhero with braids'), ('bohater', 'superhero'), ('lotnicy', 'little pilots'), ('litery', 'kids on letters'), ('wlasna', 'card from the panel')], default='f', max_length=10, verbose_name='design'),
        ),
        migrations.CreateModel(
            name='CardPhoto',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('place', models.PositiveSmallIntegerField(default=0)),
                ('x', models.PositiveSmallIntegerField(default=50, validators=[django.core.validators.MaxValueValidator(100)], verbose_name='left – right')),
                ('y', models.PositiveSmallIntegerField(default=50, validators=[django.core.validators.MaxValueValidator(100)], verbose_name='up – down')),
                ('zoom', models.PositiveSmallIntegerField(default=100, validators=[django.core.validators.MinValueValidator(100), django.core.validators.MaxValueValidator(300)], verbose_name='closer')),
                ('photo', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='www.voucherphoto', verbose_name='photo')),
                ('card', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='photos', to='www.vouchercard')),
            ],
            options={
                'ordering': ['place'],
            },
        ),
        migrations.AddField(
            model_name='voucher',
            name='own_card',
            field=models.ForeignKey(blank=True, editable=False, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='vouchers', to='www.vouchercard', verbose_name='card from the panel'),
        ),
    ]
