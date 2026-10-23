from django.conf import settings
from django.templatetags.static import static


def site(request):
    """Adresy absolutne do `<head>` strony (canonical, og:image) i link do studia."""
    return {
        "canonical": request.build_absolute_uri(request.path),
        "og_default": request.build_absolute_uri(static("www/img/og.jpg")),
        "studio_url": settings.STUDIO_URL or "/",
    }
