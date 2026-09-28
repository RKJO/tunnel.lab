from django import forms
from django.contrib import admin
from django.contrib.admin.utils import unquote
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.core.exceptions import PermissionDenied, ValidationError
from django.http import Http404
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _

from .roles import LABELS, ROLES, last_admin, role_of, set_role


class RoleForm(forms.Form):
    role = forms.ChoiceField(label=_("role"))
    is_active = forms.BooleanField(label=_("can sign in"), required=False)

    def __init__(self, *args, choices=ROLES, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["role"].choices = choices


admin.site.unregister(User)


@admin.register(User)
class TunnelUserAdmin(UserAdmin):
    """Lista ludzi z rolą i sposobem logowania; karta obok zmienia rolę (accounts/roles.py)."""

    list_display = ("username", "role", "sign_in", "last_login")
    list_filter = ("is_superuser", "is_staff", "is_active", "groups")

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related("groups", "socialaccount_set")

    @admin.display(description=_("role"))
    def role(self, user):
        return LABELS[role_of(user)]

    @admin.display(description=_("sign-in"))
    def sign_in(self, user):
        return "Google" if user.socialaccount_set.all() else gettext("password")

    def get_urls(self):
        card = path(
            "<path:object_id>/card/",
            self.admin_site.admin_view(self.card_view),
            name="auth_user_card",
        )
        return [card, *super().get_urls()]

    def card_view(self, request, object_id):
        user = self.get_object(request, unquote(object_id))
        if user is None:
            raise Http404
        if not self.has_view_permission(request, user):
            raise PermissionDenied
        can_change = self.has_change_permission(request, user)
        role = role_of(user)
        # Rola spoza trzech (personel z ręcznymi uprawnieniami) jest w liście tylko jako bieżąca.
        choices = ROLES if role in dict(ROLES) else (*ROLES, (role, LABELS[role]))
        initial = {"role": role, "is_active": user.is_active}
        form, saved = RoleForm(initial=initial, choices=choices), False
        if request.method == "POST":
            if not can_change:
                raise PermissionDenied
            form = RoleForm(request.POST, initial=initial, choices=choices)
            if form.is_valid():
                data = form.cleaned_data
                try:
                    # Najpierw oba strażniki, potem zapisy — bez połowicznej zmiany.
                    if not data["is_active"] and last_admin(user):
                        raise ValidationError(_("The last admin cannot be deactivated."))
                    # Tylko zmieniona rola: zapis samego „może się logować” nie rusza flag i grup.
                    if "role" in form.changed_data:
                        set_role(user, data["role"])
                except ValidationError as exc:
                    form.add_error(None, exc)
                else:
                    user.is_active = data["is_active"]
                    user.save(update_fields=["is_active"])
                    self.log_change(request, user, [{"changed": {"fields": form.changed_data}}])
                    saved = True
        return TemplateResponse(request, "admin/auth/user/card.html", {
            "person": user,
            "form": form,
            "saved": saved,
            "can_change": can_change,
            "google": user.socialaccount_set.exists(),
            "change_url": reverse("admin:auth_user_change", args=[user.pk]),
        })
