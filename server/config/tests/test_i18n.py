import gettext
import io
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import User
from django.template.loader import render_to_string
from django.test import SimpleTestCase, TestCase

from config.po import mo_bytes, parse_po

PO = r'''
msgid ""
msgstr ""
"Content-Type: text/plain; charset=UTF-8\n"

#, fuzzy
msgid "Draft"
msgstr "Szkic"

msgid "Pose"
msgstr "Pozycja"

msgid ""
"Long "
"line"
msgstr "Długi \"wiersz\""
'''


class PoCompilerTest(SimpleTestCase):
    def test_round_trip_through_gettext(self):
        t = gettext.GNUTranslations(io.BytesIO(mo_bytes(parse_po(PO))))
        self.assertEqual(t.gettext("Pose"), "Pozycja")
        self.assertEqual(t.gettext("Long line"), 'Długi "wiersz"')

    def test_fuzzy_is_skipped_like_msgfmt(self):
        self.assertNotIn("Draft", parse_po(PO))

    def test_committed_mo_matches_po(self):
        # Zapomniany `compile_po` po edycji .po = stare tłumaczenia na produkcji.
        found = [
            po for root in settings.LOCALE_PATHS for po in Path(root).glob("*/LC_MESSAGES/*.po")
        ]
        self.assertTrue(found)
        for po in found:
            fresh = mo_bytes(parse_po(po.read_text(encoding="utf-8")))
            mo = po.with_suffix(".mo").read_bytes()
            self.assertEqual(mo, fresh, f"{po}: manage.py compile_po")


class LanguageSwitchTest(TestCase):
    def test_default_is_polish_even_for_english_browser(self):
        res = self.client.get("/admin/login/", HTTP_ACCEPT_LANGUAGE="en")
        self.assertContains(res, "Zaloguj się")

    def test_cookie_switches_to_english(self):
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = "en"
        self.assertContains(self.client.get("/admin/login/"), "Log in")

    def test_unknown_cookie_falls_back_to_polish(self):
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = "de"
        self.assertContains(self.client.get("/admin/login/"), "Zaloguj się")

    def test_set_language_sets_cookie_and_goes_back(self):
        # Pod /admin/: proxy Vite i nginx przepuszczają tylko /admin, a ciasteczko ze ścieżką
        # /admin/ nie zmienia języka aplikacji ani /login/ (zostają po polsku).
        res = self.client.post("/admin/i18n/setlang/", {"language": "en", "next": "/admin/"})
        self.assertRedirects(res, "/admin/", fetch_redirect_response=False)
        cookie = res.cookies[settings.LANGUAGE_COOKIE_NAME]
        self.assertEqual(cookie.value, "en")
        self.assertEqual(cookie["path"], "/admin/")

    def test_language_survives_browser_restart(self):
        # Bez max-age ciasteczko jest sesyjne — po zamknięciu przeglądarki admin wraca do polskiego.
        res = self.client.post("/admin/i18n/setlang/", {"language": "en", "next": "/admin/"})
        self.assertEqual(res.cookies[settings.LANGUAGE_COOKIE_NAME]["max-age"], 365 * 24 * 60 * 60)


class AdminPolishTest(TestCase):
    def test_list_titles(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        for url, title in (("library/formation", "Wybierz do zmiany: Figura"),
                           ("www/like", "Wybierz do zmiany: polubienie")):
            self.assertContains(self.client.get(f"/admin/{url}/"), f"<h1>{title}</h1>")

    def test_print_toolbar(self):
        # `translate` podwaja `%` w msgid: z pojedynczym w .po napis zostawał po angielsku.
        html = render_to_string("www/voucher_druk.html", {"vouchers": []})
        self.assertIn("skala 100%.", html)
        self.assertNotIn("In the print dialog", html)
