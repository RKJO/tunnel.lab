from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

# Nazwa grupy w bazie (dane, nie tłumaczone); na ekranie etykieta z `ROLES`.
LIBRARY_EDITOR = "library-editor"
ROLES = (("instructor", _("Instructor")), ("editor", _("Library editor")), ("admin", _("Admin")))


def role_of(user):
    """Instruktor: sama aplikacja. Redaktor: zakładka Biblioteka w adminie. Admin: wszystko."""
    if user.is_superuser:
        return "admin"
    # `.all()`, nie `.filter()` — lista użytkowników ma `prefetch_related("groups")`.
    if user.is_staff and any(g.name == LIBRARY_EDITOR for g in user.groups.all()):
        return "editor"
    return "instructor"


def set_role(user, role):
    """Rola → flagi i grupa. Ostatni admin nie traci roli: nikt nie zarządzałby wtedy kontami."""
    others = User.objects.filter(is_superuser=True).exclude(pk=user.pk)
    if user.is_superuser and role != "admin" and not others.exists():
        raise ValidationError(_("The last admin cannot lose the Admin role."))
    editors = Group.objects.get(name=LIBRARY_EDITOR)
    user.is_superuser = role == "admin"
    user.is_staff = role in ("admin", "editor")
    user.save(update_fields=["is_superuser", "is_staff"])
    if role == "editor":
        user.groups.add(editors)
    else:
        user.groups.remove(editors)
