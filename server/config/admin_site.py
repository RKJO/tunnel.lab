from django.contrib import admin
from django.urls import reverse
from django.utils.translation import gettext_lazy as _

# Zakładki panelu (A-lite, 2026-09-28): biblioteka z aplikacji i wszystko o kontach.
TABS = (
    ("library", _("Library"), ("library",)),
    ("www", _("Site and vouchers"), ("www",)),
    ("people", _("Permissions"), ("auth", "account", "socialaccount", "sites", "authtoken")),
)
# Kolejność w zakładce: łańcuch budowania z aplikacji, potem słowniki; ludzie przed technicznymi.
ORDER = (
    "pose", "posekind", "clip", "formation", "sequence", "pool", "discipline", "playersettings",
    "user", "tokenproxy", "group", "emailaddress", "socialaccount", "socialapp", "socialtoken",
    "site", "voucher", "vouchershop", "vouchercard", "voucherphoto", "payee", "inquiry",
    "quotesettings", "article", "socialpost", "like",
)
# „Grupy” Django pokazujemy jako role (accounts/roles.py).
RENAME = {"group": _("Roles")}


def tab_of(app_label):
    return next((key for key, _name, labels in TABS if app_label in labels), None)


def _rank(model):
    name = model["object_name"].lower()
    return ORDER.index(name) if name in ORDER else len(ORDER)


class TunnelAdminSite(admin.AdminSite):
    site_header = "tunnel.lab"
    site_title = "tunnel.lab admin"
    index_title = _("Library and permissions")

    def get_app_list(self, request, app_label=None):
        # Strona jednej aplikacji (/admin/auth/) zostaje po staremu — zakładki ma lista całości.
        if app_label:
            return super().get_app_list(request, app_label)
        apps = self._build_app_dict(request)
        tabs = []
        for key, name, labels in TABS:
            models = sorted(
                (m for label in labels for m in apps.get(label, {}).get("models", [])), key=_rank
            )
            if not models:
                continue  # Redaktor biblioteki nie widzi zakładki Uprawnienia
            for m in models:
                m["name"] = RENAME.get(m["object_name"].lower(), m["name"])
                # ponytail: COUNT na model przy każdej stronie admina (kilkanaście szybkich
                # zapytań) dla liczników w szynie; cache, gdy tabele urosną.
                m["count"] = self._registry[m["model"]].get_queryset(request).count()
            tabs.append({
                "name": name,
                "app_label": key,
                "app_url": models[0]["admin_url"] or reverse("admin:index", current_app=self.name),
                "has_module_perms": True,
                "models": models,
            })
        return tabs

    def login(self, request, extra_context=None):
        """Po zalogowaniu do admina strona startowa (Lab, vouchery, wycena), chyba że ktoś szedł
        pod konkretny adres panelu."""
        index = reverse("admin:index", current_app=self.name)
        for name in ("GET", "POST"):
            if getattr(request, name).get("next", index) == index:
                params = getattr(request, name).copy()
                params["next"] = reverse("start")
                setattr(request, name, params)
        return super().login(request, extra_context)

    def each_context(self, request):
        context = super().each_context(request)
        tab = self.tab_for(request)
        context["admin_tab"] = tab
        context["tab_apps"] = [a for a in context["available_apps"] if a["app_label"] == tab]
        return context

    def tab_for(self, request):
        """Zakładka z adresu: /admin/<app_label>/… → jej zakładka; strona główna → Biblioteka."""
        rest = request.path.removeprefix(reverse("admin:index", current_app=self.name))
        return tab_of(rest.split("/", 1)[0]) or "library"
