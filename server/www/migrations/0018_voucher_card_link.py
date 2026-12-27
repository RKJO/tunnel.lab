from django.db import migrations

# W mailu są teraz dwa linki: do druku i do zmiany karty (tylko dla kupującego). Zdania przepisane
# przez Rafała zostają.
MAIL = [
    ("- Link otwiera voucher na kartce A4.", "- Link „Do druku” otwiera voucher na kartce A4."),
    ("- Możesz też po prostu przekazać link albo PDF dalej.",
     "- Możesz też po prostu przekazać link do druku albo PDF dalej."),
]


def reword(apps, pairs):
    for shop in apps.get_model("www", "VoucherShop").objects.all():
        for old, new in pairs:
            shop.voucher_mail = shop.voucher_mail.replace(old, new)
        shop.save()


class Migration(migrations.Migration):

    dependencies = [("www", "0017_voucher_new_cards")]

    operations = [
        migrations.RunPython(
            lambda apps, _: reword(apps, MAIL),
            lambda apps, _: reword(apps, [(new, old) for old, new in MAIL]),
        ),
    ]
