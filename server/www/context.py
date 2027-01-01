from django.conf import settings
from django.templatetags.static import static
from django.utils.functional import SimpleLazyObject


def site(request):
    """Adresy absolutne do `<head>` strony (canonical, og:image) i link do studia."""
    return {
        "canonical": request.build_absolute_uri(request.path),
        "og_default": request.build_absolute_uri(static("www/img/og.jpg")),
        "studio_url": settings.STUDIO_URL or "/",
        # Link „Voucher” w menu strony, gdy sprzedaż jest włączona; zapytanie tylko tam, gdzie
        # szablon o to pyta (admin i studio go nie płacą).
        "voucher_shop": SimpleLazyObject(_shop_enabled),
        # Link „Artykuły” w menu, gdy jest co czytać; zapytanie tylko tam, gdzie szablon o to pyta.
        "has_articles": SimpleLazyObject(_has_articles),
    }


def _shop_enabled():
    from .models import VoucherShop

    shop = VoucherShop.objects.filter(pk=1).first()
    return bool(shop and shop.selling)


def _has_articles():
    from .models import Article

    return Article.objects.filter(published=True).exists()
