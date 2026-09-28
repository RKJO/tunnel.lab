from django.contrib.auth.models import Group, Permission, User
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.translation import gettext_lazy as _

# Nazwa grupy w bazie (dane, nie tłumaczone); na ekranie etykieta z `ROLES`.
LIBRARY_EDITOR = "library-editor"
ROLES = (("instructor", _("Instructor")), ("editor", _("Library editor")), ("admin", _("Admin")))
# Personel z uprawnieniami nadanymi ręcznie (bez grupy redaktora) — tylko do wyświetlania: karta tej
# roli nie ustawia, więc zapis bez zmiany roli niczego mu nie odbiera (final review, 2026-09-28).
LABELS = {**dict(ROLES), "staff": _("Staff (own permissions)")}


def role_of(user):
    """Instruktor: sama aplikacja. Redaktor: zakładka Biblioteka w adminie. Admin: wszystko."""
    if user.is_superuser:
        return "admin"
    if not user.is_staff:
        return "instructor"
    # `.all()`, nie `.filter()` — lista użytkowników ma `prefetch_related("groups")`.
    return "editor" if any(g.name == LIBRARY_EDITOR for g in user.groups.all()) else "staff"


def last_admin(user):
    """Jedyny AKTYWNY admin — wyłączony nie zarządza kontami, więc się nie liczy."""
    others = User.objects.filter(is_superuser=True, is_active=True).exclude(pk=user.pk)
    return user.is_superuser and user.is_active and not others.exists()


@transaction.atomic
def set_role(user, role):
    """Rola → flagi i grupa. Ostatni admin nie traci roli: nikt nie zarządzałby wtedy kontami."""
    if role != "admin" and last_admin(user):
        raise ValidationError(_("The last admin cannot lose the Admin role."))
    # Grupę da się skasować w zakładce Uprawnienia — wraca z tym, co nadaje jej migracja 0001.
    editors, created = Group.objects.get_or_create(name=LIBRARY_EDITOR)
    if created:
        editors.permissions.set(Permission.objects.filter(content_type__app_label="library"))
    user.is_superuser = role == "admin"
    user.is_staff = role in ("admin", "editor")
    user.save(update_fields=["is_superuser", "is_staff"])
    if role == "editor":
        user.groups.add(editors)
    else:
        user.groups.remove(editors)
