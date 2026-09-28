from django.contrib.admin.apps import AdminConfig


class TunnelAdminConfig(AdminConfig):
    """Podmienia `admin.site` na panel z zakładkami; rejestracje (`@admin.register`) bez zmian."""

    default_site = "config.admin_site.TunnelAdminSite"
