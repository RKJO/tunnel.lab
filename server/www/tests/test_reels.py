import json

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token

from library.models import Clip, Formation
from library.tests.test_packs import FIGURE, POSE, flight
from www.models import ReelFlight, SocialPost


class ReelsTest(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.create_superuser("rafal", "r@example.com", "x"))
        self.post("/api/drafts/", [POSE, flight(), FIGURE])
        self.clip = Clip.objects.get()
        self.reel = SocialPost.objects.get(number=2)

    def post(self, path, body, code=200):
        res = self.client.post(path, json.dumps(body), content_type="application/json")
        self.assertEqual(res.status_code, code, res.content)
        return res.json()

    def pin(self, code=200, **more):
        body = {"kind": "clips", "slug": self.clip.slug, **more}
        return self.post(f"/api/reels/{self.reel.pk}/flight/", body, code)

    def test_pin_and_unpin(self):
        for _ in range(2):  # drugie dotknięcie nie dubluje
            flights = self.pin()["flights"]
            self.assertEqual([(f["number"], f["state"], f["link"]) for f in flights],
                             [(f"T{self.clip.pk}", "todo", f"?track={self.clip.slug}")])
        self.pin(kind="formations", slug=Formation.objects.get().slug)
        listed = {r["number"]: len(r["flights"]) for r in self.client.get("/api/reels/").json()}
        self.assertEqual((len(listed), listed[2], listed[3]), (13, 2, 0))
        self.assertEqual(len(self.pin(on=False)["flights"]), 1)
        self.pin(400, kind="pools")
        self.pin(404, slug="nie-ma")

    def test_published_reels_are_not_offered(self):
        SocialPost.objects.filter(pk=self.reel.pk).update(status="published")
        self.assertNotIn(2, [r["number"] for r in self.client.get("/api/reels/").json()])

    def test_the_reel_follows_the_approved_copy(self):
        self.pin()
        path = f"/api/clips/{self.clip.slug}/review/"
        own = self.post(path, {"state": "approved"})["slug"]
        self.assertNotEqual(own, self.clip.slug)
        self.assertEqual([f.target.slug for f in self.reel.flights.all()], [own])
        # Już przypięta kopia i ponownie przypięty szkic: po zatwierdzeniu zostaje jedna.
        self.pin()
        self.post(path, {"state": "approved"})
        self.assertEqual([f.target.slug for f in self.reel.flights.all()], [own])

    def test_the_plan_says_what_is_missing(self):
        page = self.client.get("/start/social/")
        self.assertContains(page, "Brak lotu", count=13)
        self.pin()
        page = self.client.get("/start/social/")
        self.assertContains(page, "Brak lotu", count=12)
        self.assertContains(page, "do przejrzenia")
        self.assertContains(page, f"?track={self.clip.slug}")
        self.assertContains(page, "Bez zatwierdzonego lotu: 13")
        self.post(f"/api/clips/{self.clip.slug}/review/", {"state": "approved"})
        self.assertContains(self.client.get("/start/social/"), "Bez zatwierdzonego lotu: 12")

    def test_deleting_either_side_removes_the_pin(self):
        self.pin()
        Formation.objects.all().delete()
        self.clip.delete()
        self.assertFalse(ReelFlight.objects.exists())
        self.assertTrue(SocialPost.objects.filter(pk=self.reel.pk).exists())

    def test_only_who_plans_reels(self):
        path = f"/api/reels/{self.reel.pk}/flight/"
        key = f"Token {Token.objects.create(user=User.objects.get(username='rafal')).key}"
        self.client.logout()
        for headers in ({}, {"Authorization": key}):
            self.assertEqual(self.client.get("/api/reels/", headers=headers).status_code, 403)
            self.assertEqual(self.client.post(path, headers=headers).status_code, 403)
        self.client.force_login(User.objects.create_user("ola"))
        self.assertEqual(self.client.get("/api/reels/").status_code, 403)
