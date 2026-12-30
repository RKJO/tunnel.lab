"""Ekran „Dziś” (`/start/dzis/`): jedna otwarta sprawa, kolejka i najbliższe loty.

Każdy widzi to, co w adminie: rekordy i prawa pochodzą z `VoucherAdmin` i `InquiryAdmin`. Po
kliknięciu sprawa zostaje otwarta w nowym stanie, żeby dało się ją od razu cofnąć. Wyjście maila to
zawsze osobny ekran z adresem i treścią. Napisy tylko po polsku, jak na liście faktur.
"""
import re
from datetime import datetime, time, timedelta
from urllib.parse import quote

from django.contrib import admin, messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import reverse
from django.utils import timezone

from .faktury import to_issue
from .models import UNDO_TIME, Inquiry, Voucher, VoucherShop, plural
from .sklep import due, title

# Ruch → stany, z których wolno, i stan po kliknięciu. „Nowe” cofa pozostałe.
NEW, REPLIED, AGREED = (Inquiry.Status.NEW, Inquiry.Status.CONTACTED, Inquiry.Status.CONFIRMED)
INQUIRY_MOVES = {
    "odpisane": ((NEW,), REPLIED),
    "umowione": ((NEW, REPLIED), AGREED),
    "nowe": ((REPLIED, AGREED), NEW),
}


def can_open(request):
    user = request.user
    return user.is_staff and (user.has_perm("www.view_voucher")
                              or user.has_perm("www.view_inquiry"))


def whatsapp(inquiry):
    """Link z gotową odpowiedzią albo None, gdy z numeru nie da się go złożyć."""
    number = re.sub(r"\D", "", inquiry.phone).lstrip("0")
    if len(number) < 9:
        return None
    about = f" ({inquiry.get_offer_display()})" if inquiry.offer else ""
    text = f"Cześć {inquiry.name}, tu Made4. Dziękuję za zgłoszenie{about}."
    if inquiry.slot_date:
        text += f" Chodzi o termin {inquiry.slot_date:%d.%m.%Y}"
        text += f", godz. {inquiry.slot_from:%H:%M}." if inquiry.slot_from else "."
    return f"https://wa.me/{'48' * (len(number) == 9)}{number}?text={quote(text)}"


def voucher_case(v, shop):
    """Co z voucherem zrobić dalej: tytuł sprawy i dopisek w kolejce."""
    today, status = timezone.localdate(), Voucher.Status
    buyer = v.buyer_name or v.buyer_email or v.recipient or f"voucher nr {v.pk}"
    case = {"key": f"v{v.pk}", "voucher": v, "buyer": buyer, "transfer": title(v), "note": ""}
    if v.status == status.UNPAID:
        last = due(v, shop)
        return case | {"title": f"Wpłata: {buyer}", "due": last, "late": last < today,
                       "note": f"{'po terminie' if last < today else 'do'} {last:%d.%m}"}
    if v.status == status.BOOKED and v.flight_date and v.flight_date < today:
        return case | {"title": f"Po locie: {v.recipient or buyer}", "flown": True,
                       "note": f"{v.flight_date:%d.%m}"}
    if v.can_undo and v.buyer_email and not v.sent:
        return case | {"title": f"Do wysłania: {buyer}", "note": f"opłacony {v.paid:%d.%m}"}
    return case | {"title": f"Voucher: {v.recipient or buyer}"}


def inquiry_case(z):
    when = f"{z.slot_date:%d.%m}" if z.slot_date else z.preferred
    if z.slot_date and z.slot_from:
        when += f", {z.slot_from:%H:%M}"
    return {"key": f"z{z.pk}", "inquiry": z, "whatsapp": whatsapp(z), "note": when,
            "title": f"{z.name}: {z.get_offer_display() or 'zgłoszenie ze strony'}"}


def move(request, vouchers, inquiries, key):
    """Kliknięcie w otwartej sprawie; zwraca False, gdy nic już nie było do zmiany."""
    what, pk = request.POST.get("ruch"), key[1:]
    if key[0] == "v":
        found = vouchers.get_queryset(request).filter(pk=pk).first()
        return bool(found) and what in ("aktywuj", "cofnij") and vouchers.settle(
            request, found, undo=what == "cofnij")
    if not inquiries.has_change_permission(request):
        raise PermissionDenied
    before, after = INQUIRY_MOVES.get(what, ((), None))
    found = inquiries.get_queryset(request).filter(pk=pk, status__in=before).first()
    if found:
        found.status = after
        found.save(update_fields=["status"])
        inquiries.log_change(request, found, [{"changed": {"fields": ["status"]}}])
    return bool(found)


def open_cases(request, shop):
    """Kolejka i to, z czego powstała: `(sprawy, vouchery, zgłoszenia, aktywowane, niewysłane)`."""
    vouchers, inquiries = (admin.site._registry[m] for m in (Voucher, Inquiry))
    today, status = timezone.localdate(), Voucher.Status
    mine, asked = Voucher.objects.none(), Inquiry.objects.none()
    if vouchers.has_view_permission(request):
        mine = vouchers.get_queryset(request)
    if inquiries.has_view_permission(request):
        asked = inquiries.get_queryset(request)

    activated = mine.filter(status=status.ACTIVE, sold_before__isnull=False)
    # Niewysłany przypomina o sobie, dopóki aktywację da się cofnąć. Kto dał kartkę do ręki, nie
    # musi nic odhaczać.
    unsent = activated.filter(sent=None, paid__gte=today - UNDO_TIME).exclude(buyer_email="")
    queue = [voucher_case(v, shop) for v in unsent]
    queue += [inquiry_case(z) for z in asked.filter(status=NEW).order_by("created")]
    queue += [voucher_case(v, shop) for v in mine.filter(
        status=status.BOOKED, flight_date__lt=today).order_by("flight_date")]
    queue += [voucher_case(v, shop) for v in mine.filter(status=status.UNPAID).order_by("sold")]
    return queue, mine, asked, activated, unsent


def summary(n):
    return f"{n} {plural(n, 'sprawa czeka', 'sprawy czekają', 'spraw czeka')}" if n else ""


@login_required(login_url="login")
def today_view(request):
    if not can_open(request):
        return redirect("start")
    vouchers, inquiries = (admin.site._registry[m] for m in (Voucher, Inquiry))
    key = request.GET.get("co", "")
    if not re.fullmatch(r"[vz]\d{1,9}", key):
        key = ""
    if request.method == "POST":
        if not key or not move(request, vouchers, inquiries, key):
            messages.warning(request, "Nic nie zmieniono: ta sprawa ma już inny stan.")
        return redirect(f"{reverse('dzis')}?co={key}")

    today, status, shop = timezone.localdate(), Voucher.Status, VoucherShop.load()
    queue, mine, asked, activated, unsent = open_cases(request, shop)

    # Sprawa z adresu, choćby już załatwiona; bez niej pierwsza z kolejki.
    case = next((c for c in queue if c["key"] == key), None)
    if key and not case:
        found = (mine if key[0] == "v" else asked).filter(pk=key[1:]).first()
        case = found and (voucher_case(found, shop) if key[0] == "v" else inquiry_case(found))
    case = case or next(iter(queue), None)
    if case and "voucher" in case:  # jeden mail z całym zakupem, jak z listy
        ids = unsent.filter(buyer_email=case["voucher"].buyer_email).values_list("pk", flat=True)
        case["ids"] = ",".join(map(str, ids))

    booked = mine.filter(status=status.BOOKED)
    flights = [{"day": v.flight_date, "time": v.flight_time, "key": f"v{v.pk}",
                "who": v.recipient or v.buyer_name or str(v),
                "what": f"{v.time_text}, {v.get_flight_place_display()}"}
               for v in booked.filter(flight_date__gte=today)]
    flights += [{"day": z.slot_date, "time": z.slot_from, "key": f"z{z.pk}", "who": z.name,
                 "what": z.get_offer_display() or "zajęcia"}
                for z in asked.filter(status=AGREED, slot_date__gte=today)]
    flights.sort(key=lambda f: datetime.combine(f["day"], f["time"] or time.max))

    return TemplateResponse(request, "admin/www/dzis.html", {
        **admin.site.each_context(request), "admin_tab": "dzis", "is_nav_sidebar_enabled": False,
        "title": "Dziś", "today": today, "tomorrow": today + timedelta(days=1),
        "summary": summary(len(queue)),
        "case": case, "rest": [c for c in queue if c is not case],
        "can_change": case and (vouchers if case["key"][0] == "v" else inquiries)
        .has_change_permission(request),
        "payee": shop.payee, "flights": flights[:10],
        "undated": booked.filter(flight_date=None),
        "ending": mine.filter(status=status.ACTIVE, valid_until__gte=today,
                              valid_until__lte=today + timedelta(days=30)).order_by("valid_until"),
        "settled": activated.filter(paid=today),
        "invoices": len(to_issue()) if request.user.is_superuser else 0,
    })
