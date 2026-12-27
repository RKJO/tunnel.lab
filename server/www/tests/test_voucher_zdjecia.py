"""Galeria zdjęć na vouchery: zapis z Laboratorium, wgranie w panelu, usuwanie, podpis źródeł."""
from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.urls import reverse

from accounts.roles import set_role
from library.tests.test_api_cover import JPEG, WEBP, image
from www.models import SKY_CREDIT, VoucherPhoto

API = "/api/voucher-photos/"
ADD = reverse("admin:www_voucherphoto_add")
LIST = reverse("admin:www_voucherphoto_changelist")


class VoucherPhotoTests(TestCase):
    def setUp(self):
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.media = Path(media.name)
        patcher = override_settings(MEDIA_ROOT=self.media, MEDIA_URL="/media/")
        patcher.enable()
        self.addCleanup(patcher.disable)
        self.seller = User.objects.create_user("instruktor", password="x")
        set_role(self.seller, "vouchers")
        self.client.force_login(self.seller)

    def test_lab_saves_a_photo_with_the_sky_credits(self):
        response = self.client.post(API, {"file": image(), "name": "Belly", "scenery": "sky"})
        self.assertEqual(response.status_code, 201)
        photo = VoucherPhoto.objects.get(pk=response.json()["id"])
        self.assertEqual((photo.name, photo.credits), ("Belly", SKY_CREDIT))
        self.assertTrue((self.media / photo.file.name).is_file())

    def test_tunnel_photo_needs_no_credits(self):
        self.client.post(API, {"file": image(), "scenery": "tunnel"})
        self.assertEqual(VoucherPhoto.objects.get().credits, "")

    def test_own_credit_does_not_replace_the_sky_sources(self):
        photo = VoucherPhoto(scenery="sky", credit="fot. Jan")
        self.assertEqual(photo.credits, f"fot. Jan\n{SKY_CREDIT}")

    def test_api_checks_the_content_and_the_permission(self):
        response = self.client.post(API, {"file": image(b"<svg onload=alert(1)>", "a.webp")})
        self.assertEqual(response.status_code, 400)
        self.assertIn("2 MB", response.json()["detail"])
        self.client.force_login(User.objects.create_user("obcy", password="x"))
        self.assertEqual(self.client.post(API, {"file": image()}).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.post(API, {"file": image()}).status_code, 403)
        self.assertFalse(VoucherPhoto.objects.exists())

    def test_panel_uploads_to_the_same_gallery(self):
        response = self.client.post(ADD, {
            "file": image(JPEG, "Jan Kowalski.html"), "name": "Lot", "credit": "fot. Jan",
        })
        self.assertRedirects(response, LIST)
        photo = VoucherPhoto.objects.get()
        self.assertRegex(photo.file.name, r"^vouchers/[0-9a-f]{32}\.jpg$")
        page = self.client.get(LIST)
        self.assertContains(page, photo.file.url)
        self.assertContains(page, "Lot")

    def test_the_file_stays_the_same_and_goes_with_the_record(self):
        photo = VoucherPhoto.objects.create(file=image(WEBP), name="A")
        url = reverse("admin:www_voucherphoto_change", args=[photo.pk])
        self.client.post(url, {"file": image(JPEG, "b.jpg"), "name": "B", "credit": ""})
        before = photo.file.name
        photo.refresh_from_db()
        self.assertEqual((photo.name, photo.file.name), ("B", before))
        delete = reverse("admin:www_voucherphoto_delete", args=[photo.pk])
        self.client.post(delete, {"post": "yes"})
        self.assertFalse(VoucherPhoto.objects.exists())
        self.assertFalse((self.media / before).exists())

    def test_gallery_is_for_those_who_issue_vouchers(self):
        editor = User.objects.create_user("redaktor", password="x")
        set_role(editor, "editor")
        self.client.force_login(editor)
        self.assertEqual(self.client.get(LIST).status_code, 403)
