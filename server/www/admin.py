from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from .models import Article, ArticleImage, Inquiry, Like, Voucher


class ArticleImageInline(admin.TabularInline):
    model = ArticleImage
    extra = 1
    readonly_fields = ("snippet",)

    @admin.display(description=_("paste into the body"))
    def snippet(self, obj):
        return f"![{obj.alt}]({obj.file.url})" if obj.file else ""


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    list_display = ("title", "offer", "published", "updated")
    list_editable = ("published",)
    list_filter = ("published", "offer")
    search_fields = ("title", "body")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [ArticleImageInline]


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    """Lista zgłoszeń z formularza: przegląd i status, bez edycji treści."""

    list_display = ("created", "name", "phone", "offer", "slot_date", "slot_from", "status")
    list_editable = ("status",)
    list_filter = ("status", "offer")
    search_fields = ("name", "phone")
    readonly_fields = (
        "created", "name", "phone", "level", "offer", "slot_date", "slot_from",
        "preferred", "message", "source",
    )

    def has_add_permission(self, request):
        # Zgłoszenia przychodzą tylko z formularza strony.
        return False


@admin.register(Like)
class LikeAdmin(admin.ModelAdmin):
    """Liczniki serc z kart „Zobacz w 3D”: podgląd i ręczna poprawka, gdy ktoś je nabije."""

    list_display = ("target", "count")
    search_fields = ("target",)


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    """Vouchery-prezenty: kod do sprawdzenia przy umawianiu lotu i jego status."""

    list_display = (
        "__str__", "minutes", "valid_until", "status", "buyer_email", "recipient", "sold",
    )
    list_editable = ("status",)
    list_filter = ("status", "minutes")
    search_fields = ("code", "buyer_email", "recipient")
