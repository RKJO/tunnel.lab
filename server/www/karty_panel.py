"""Karty voucherów składane w panelu: lista z podglądami."""

from django.contrib import admin
from django.utils.text import capfirst

from .models import VoucherCard
from .zdjecia import LikeVouchers


@admin.register(VoucherCard)
class VoucherCardAdmin(LikeVouchers, admin.ModelAdmin):
    """Kafle zamiast tabeli: templates/admin/www/vouchercard/change_list.html."""

    actions = None

    def has_add_permission(self, request):
        return False  # do czasu ekranu edycji

    has_change_permission = has_delete_permission = lambda self, request, obj=None: False

    def get_queryset(self, request):
        return super().get_queryset(request).filter(archived=False)

    def changelist_view(self, request, extra_context=None):
        title = capfirst(self.opts.verbose_name_plural)
        return super().changelist_view(request, {"title": title, **(extra_context or {})})
