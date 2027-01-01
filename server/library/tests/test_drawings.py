"""Rysunki na klatce lotu: prywatne, jeden na moment, znikają z rekordem."""
import json

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token

from library.drafts import drafts_author
from library.models import Clip, Drawing
from library.tests.test_packs import FIGURE, POSE, flight

CAMERA = {"position": [0, 2, 6], "target": [0, 1.5, 0], "fov": 50, "aspect": 0.5}
ARROW = {"type": "arrow", "color": "#f5c518", "label": "kolano", "flyer": 0, "part": "shin_right",
         "k": 0.5, "a": [0, 0, 0], "m": [0.1, 0, 0], "b": [0.2, 0, 0]}
TURN = {"type": "turn", "color": "#ff5038", "flyer": 0, "part": "pelvis", "k": 0.5,
        "u": [1, 0, 0], "deg": -90}
PEN = {"type": "pen", "color": "#f3ece3", "flyer": 0, "part": None, "pts": [[0, 0, 0], [1, 1, 1]]}


class DrawingsTest(TestCase):
    def setUp(self):
        self.rafal = User.objects.create_superuser("rafal", "r@example.com", "haslo")
        self.client.force_login(self.rafal)
        res = self.client.post("/api/drafts/", json.dumps([POSE, flight(), FIGURE]),
                               content_type="application/json")
        self.assertEqual(res.status_code, 200, res.content)
        self.clip = Clip.objects.get()
        self.url = f"/api/drawings/clips/{self.clip.slug}/"

    def put(self, code=200, url=None, **more):
        body = {"t": 1.234, "camera": CAMERA, "items": [ARROW, TURN, PEN], **more}
        res = self.client.put(url or self.url, json.dumps(body), content_type="application/json")
        self.assertEqual(res.status_code, code, res.content)
        return res

    def mine(self):
        return self.client.get(self.url).json()

    def test_one_drawing_per_moment_and_empty_removes_it(self):
        self.put()
        self.put(items=[ARROW])
        self.put(t=0.5)
        self.assertEqual([(d["t"], len(d["items"])) for d in self.mine()], [(0.5, 3), (1.23, 1)])
        self.assertEqual(self.mine()[1]["camera"], CAMERA)
        self.put(204, items=[])
        self.assertEqual([d["t"] for d in self.mine()], [0.5])

    def test_only_the_author_sees_a_drawing(self):
        self.put()
        self.client.force_login(User.objects.create_superuser("ola", "o@example.com", "haslo"))
        self.assertEqual(self.mine(), [])
        self.put(items=[PEN])
        self.assertEqual(Drawing.objects.count(), 2)
        self.client.logout()
        Clip.objects.update(published=True)
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.put(403)

    def test_the_drafts_key_does_not_draw(self):
        key = Token.objects.create(user=drafts_author()).key
        self.client.logout()
        res = self.client.get(self.url, headers={"Authorization": f"Token {key}"})
        self.assertEqual(res.status_code, 403)

    def test_bad_drawings_are_refused(self):
        for bad in (
            {"t": -1}, {"t": "1"}, {"t": True}, {"items": "x"}, {"items": [PEN] * 61},
            {"camera": {}}, {"camera": {**CAMERA, "fov": "50"}}, {"items": [5]},
            {"items": [{**ARROW, "type": "kot"}]}, {"items": [{**ARROW, "type": []}]},
            {"items": [{**ARROW, "color": "red"}]}, {"items": [{**ARROW, "label": "x" * 41}]},
            {"items": [{**ARROW, "part": "<b>"}]}, {"items": [{**ARROW, "a": [0, 0]}]},
            {"items": [{**ARROW, "flyer": 0.5}]}, {"items": [{**TURN, "part": None}]},
            {"items": [{**TURN, "deg": 999}]}, {"items": [{**PEN, "pts": [[0, 0, 0]]}]},
            {"items": [{**PEN, "pts": [[0, 0, 0]] * 601}]},
        ):
            with self.subTest(bad=str(bad)[:80]):
                self.put(400, **bad)
        self.put(400, url="/api/drawings/pools/x/")
        self.put(404, url="/api/drawings/clips/nie-ma/")
        self.assertFalse(Drawing.objects.exists())

    def test_unknown_fields_do_not_reach_the_database(self):
        self.put(items=[{**ARROW, "html": "<script>"}])
        self.assertNotIn("html", Drawing.objects.get().items[0])

    def test_drawings_follow_an_approved_sketch_and_go_with_the_record(self):
        self.put()
        res = self.client.post(f"/api/clips/{self.clip.slug}/review/", {"state": "approved"})
        own = Clip.objects.get(slug=res.json()["slug"])
        self.assertNotEqual(own.pk, self.clip.pk)
        self.assertEqual(self.mine(), [])
        self.assertEqual(own.drawings.count(), 1)
        own.delete()
        self.assertFalse(Drawing.objects.exists())
