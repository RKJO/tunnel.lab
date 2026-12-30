from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse

from www.models import SocialPost


class SocialPageTest(TestCase):
    def test_owner_sees_the_plan_split_by_status(self):
        self.client.force_login(User.objects.create_superuser("owner"))
        SocialPost.objects.create(title="Już w sieci", status="published")
        res = self.client.get(reverse("social"))
        counts = {status: len(posts) for status, _title, posts in res.context["groups"]}
        self.assertEqual(counts, {"ready": 0, "planned": 13, "published": 1})
        self.assertContains(res, "Carving head down")
        self.assertContains(self.client.get(reverse("start")), reverse("social"))

    def test_without_permission_there_is_no_page(self):
        self.client.force_login(User.objects.create_user("instructor"))
        self.assertEqual(self.client.get(reverse("social")).status_code, 403)

    def test_anonymous_goes_to_login(self):
        self.assertEqual(self.client.get(reverse("social")).status_code, 302)
