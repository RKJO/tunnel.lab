"""Faktury do wystawienia: lista do przepisania do mBanku i ten sam wykaz mailem raz w miesiącu.

Aplikacja niczego nie wysyła do mBanku ani do KSeF: fakturę wystawia Rafał, tu ją odhacza. Lista
obejmuje vouchery wszystkich instruktorów, bo pieniądze wpływają zawsze na konto Made4. Napisy tylko
po polsku: stronę i mail widzi wyłącznie właściciel.
"""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib import messages
from django.core.exceptions import PermissionDenied
from django.core.mail import EmailMessage
from django.shortcuts import get_object_or_404, redirect
from django.template.loader import render_to_string
from django.template.response import TemplateResponse
from django.urls import reverse
from django.utils import timezone

from .models import VAT, Voucher


def zl(amount):
    return f"{amount:.2f}".replace(".", ",")


def rows(v):
    """Pola faktury: (nazwa, wartość do wklejenia); pusta wartość to „brak”."""
    amounts = [("Kwota", "")]
    if v.price is not None:  # kwota zapłacona to brutto; VAT jest resztą, więc suma się zgadza
        net = (v.price / (1 + VAT)).quantize(Decimal("0.01"))
        amounts = [("Netto (zł)", zl(net)), ("VAT 23% (zł)", zl(v.price - net)),
                   ("Brutto (zł)", zl(v.price))]
    return [
        ("Kupujący", v.invoice_name), ("Adres", v.invoice_address), ("NIP", v.invoice_nip),
        ("Za co", f"Voucher Made4 nr {v.pk}: Pierwszy lot z coachem, {v.minutes} {v.minutes_word} "
                  "w tunelu"),
        *amounts, ("Data sprzedaży", f"{v.sold:%d.%m.%Y}"),
    ]


def sales(**filters):
    """Opłacone vouchery (nieaktywny czeka na wpłatę, anulowany to zwrot), od najstarszego."""
    paid = [Voucher.Status.ACTIVE, Voucher.Status.BOOKED, Voucher.Status.USED]
    return Voucher.objects.filter(status__in=paid, **filters).select_related(
        "instructor").order_by("sold", "pk")


def to_issue(**filters):
    return [(v, rows(v)) for v in sales(invoice=True, invoice_issued=False, **filters)]


def last_month():
    """Pierwszy dzień poprzedniego i bieżącego miesiąca."""
    this = timezone.localdate().replace(day=1)
    return (this - timedelta(days=1)).replace(day=1), this


def invoices_view(model_admin, request):
    """`/admin/www/voucher/invoices/`: kopiowanie pól do mBanku i odhaczanie wystawionych."""
    if not request.user.is_superuser:
        raise PermissionDenied
    if request.method == "POST":
        v = get_object_or_404(sales(invoice=True), pk=request.POST.get("issued"))
        if not v.invoice_issued:
            v.invoice_issued = True
            v.save(update_fields=["invoice_issued"])
            model_admin.log_change(request, v, "Faktura wystawiona.")
        model_admin.message_user(
            request, f"Faktura za voucher nr {v.pk} odhaczona. Pomyłka? Odznacz „faktura "
                     "wystawiona” na liście voucherów.", messages.SUCCESS)
        return redirect("admin:www_voucher_invoices")
    return TemplateResponse(request, "admin/www/voucher/invoices.html", {
        **model_admin.admin_site.each_context(request),
        "opts": model_admin.model._meta, "title": "Faktury do wystawienia",
        "vouchers": to_issue(), "without": sales(invoice=False, sold__gte=last_month()[0]),
    })


def mail_invoices():
    """Wykaz za zakończone miesiące; pusty też wychodzi, żeby cisza znaczyła, że cron nie działa."""
    start, end = last_month()
    vouchers = to_issue(sold__lt=end)
    body = render_to_string("www/email/faktury.txt", {
        "vouchers": vouchers, "without": sales(invoice=False, sold__gte=start, sold__lt=end),
        "month": start, "url": settings.SITE_URL + reverse("admin:www_voucher_invoices"),
    })
    EmailMessage(f"Faktury do wystawienia: {len(vouchers)}", body,
                 to=[settings.VOUCHER_ORDERS_EMAIL]).send()
    return len(vouchers)
