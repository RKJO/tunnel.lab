"""Półka „Szkice z filmu”: szkic wchodzi do bazy sam, nic go nie nadpisuje i nie widzi go gość."""
import json
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from rest_framework.authtoken.models import Token

from library.drafts import DRAFTS_USER, add_draft, drafts_author
from library.management.commands import add_drafts
from library.models import Clip, Formation, Pose, Sequence
from library.tests.test_validate import CLIP_DATA, POSE_DATA


def flight(x, pose=None):
    return {**CLIP_DATA, "waypoints": [{"t": 0, "at": {"x": x, "y": 1, "z": 0}, "poseId": pose}]}


class DraftApiTest(TestCase):
    def setUp(self):
        self.rafal = User.objects.create_user("rafal", "r@example.com", "haslo")
        self.client.force_login(self.rafal)

    def send(self, label="S-1", data=None):
        return self.client.post(
            "/api/clips/drafts/", {"label": label, "data": data or flight(0)},
            content_type="application/json",
        )

    def test_a_draft_belongs_to_the_drafts_account_and_stays_unpublished(self):
        res = self.send()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(
            {k: res.json()[k] for k in ("draft", "mine", "published")},
            {"draft": True, "mine": False, "published": False},
        )
        self.assertFalse(User.objects.get(username=DRAFTS_USER).has_usable_password())

    def test_the_same_flight_twice_is_one_record_and_another_one_gets_its_own_name(self):
        first = self.send().json()["slug"]
        again = self.send()
        self.assertEqual((again.status_code, again.json()["slug"]), (200, first))
        self.assertEqual(self.send(data=flight(1)).json()["label"], "S-1 · 2")
        self.assertEqual(self.send(data=flight(2)).json()["label"], "S-1 · 3")
        self.assertEqual(Clip.objects.get(slug=first).data["waypoints"], flight(0)["waypoints"])

    def test_a_corrected_draft_saved_under_the_same_name_leaves_the_draft_alone(self):
        draft = self.send().json()["slug"]
        mine = self.client.post(
            "/api/clips/", {"label": "S-1", "data": flight(1)}, content_type="application/json"
        ).json()
        self.assertEqual((mine["mine"], mine["draft"]), (True, False))
        self.assertNotEqual(mine["slug"], draft)
        self.assertEqual(Clip.objects.get(slug=draft).data["waypoints"], flight(0)["waypoints"])

    def test_a_guest_neither_sees_nor_sends_drafts(self):
        self.send()
        self.client.logout()
        self.assertEqual(self.client.get("/api/clips/").json(), [])
        self.assertEqual(self.send(data=flight(1)).status_code, 403)

    def review(self, slug, state="approved", kind="clips", **extra):
        return self.client.post(
            f"/api/{kind}/{slug}/review/", {"state": state}, content_type="application/json",
            **extra,
        )

    def test_an_approved_draft_becomes_my_track_and_the_original_stays(self):
        slug = self.send().json()["slug"]
        self.assertEqual(self.review(slug).status_code, 403)  # cudzy szkic, zwykły instruktor
        self.rafal.is_superuser = True
        self.rafal.save()
        done = self.review(slug).json()
        self.assertTrue(done["approved"])
        self.assertEqual((done["mine"], done["draft"], done["published"]), (True, False, False))
        draft, own = Clip.objects.get(slug=slug), Clip.objects.get(slug=done["slug"])
        self.assertNotEqual(draft.pk, own.pk)
        self.assertEqual(draft.author.username, "szkice-z-filmu")
        self.assertEqual(draft.data["waypoints"], own.data["waypoints"])
        # Drugi raz trafia w tę samą kopię, a cofnięcie na niej nie rusza szkicu.
        self.assertEqual(self.review(slug).json()["slug"], own.slug)
        self.assertEqual(Clip.objects.count(), 2)
        self.assertIsNone(self.review(own.slug, "todo").json()["approved"])
        self.assertTrue(Clip.objects.get(slug=slug).approved)

    def test_a_copy_never_overwrites_my_track_of_the_same_name(self):
        self.rafal.is_superuser = True
        self.rafal.save()
        slug = self.send("Snake", flight(0)).json()["slug"]
        body = {"label": "Snake", "data": flight(1)}
        mine = self.client.post("/api/clips/", body, content_type="application/json").json()
        done = self.review(slug).json()
        self.assertNotEqual((done["slug"], done["label"]), (mine["slug"], "Snake"))
        kept = Clip.objects.get(slug=mine["slug"]).data["waypoints"]
        self.assertNotEqual(kept, Clip.objects.get(slug=done["slug"]).data["waypoints"])

    def test_to_fix_marks_the_draft_itself(self):
        self.rafal.is_superuser = True
        self.rafal.save()
        slug = self.send().json()["slug"]
        self.review(slug)
        done = self.review(slug, "fix").json()
        self.assertEqual((done["slug"], done["needs_fix"], done["approved"]), (slug, True, None))
        self.assertEqual(self.review(slug, "dobry").status_code, 400)

    def test_a_changed_flight_goes_back_to_review_and_a_new_name_does_not(self):
        body = {"label": "Mój", "data": flight(0)}
        slug = self.client.post("/api/clips/", body, content_type="application/json").json()["slug"]
        for state in ("approved", "fix"):
            body["data"] = flight(0)
            self.client.post("/api/clips/", body, content_type="application/json")
            self.review(slug, state)
            again = self.client.post("/api/clips/", body, content_type="application/json").json()
            self.assertTrue(again["approved"] or again["needs_fix"])
            body["data"] = flight(1)
            self.client.post("/api/clips/", body, content_type="application/json")
            clip = Clip.objects.get(slug=slug)
            self.assertEqual((clip.approved, clip.needs_fix), (None, False))

    def test_an_approved_sequence_brings_its_own_figures_and_tracks(self):
        self.rafal.is_superuser = True
        self.rafal.save()
        drafts = drafts_author()
        pose = Pose.objects.create(slug="szkic-p", name="Szkic P", category="belly", author=drafts,
                                   data={**POSE_DATA, "id": "szkic-p", "name": "Szkic P"})
        flown, broken = (add_draft(f"Tor {x}", flight(x, pose.slug))[0] for x in (0, 1))
        broken.needs_fix = True
        broken.save()
        figure = Formation.objects.create(slug="szkic-f", label="F", author=drafts, data={
            "count": 2, "flyers": [{"clipId": c.slug, "offset": {"x": x, "z": 0}, "dt": 0}
                                   for x, c in enumerate((flown, broken))]})
        sequence = Sequence.objects.create(slug="szkic-s", label="S", author=drafts, data={
            "count": 2, "steps": [{"figure": figure.slug, "rotate": 0, "mirror": False}]})
        self.assertTrue(self.client.get("/api/sequences/szkic-s/").json()["draft"])
        done = self.review(sequence.slug, kind="sequences").json()
        self.assertEqual((done["mine"], done["draft"]), (True, False))
        own = Formation.objects.get(slug=done["data"]["steps"][0]["figure"])
        clips = [Clip.objects.get(slug=s["clipId"]) for s in own.data["flyers"]]
        poses = [Pose.objects.get(slug=c.data["waypoints"][0]["poseId"]) for c in clips]
        self.assertEqual({r.author for r in (own, *clips, *poses)}, {self.rafal})
        self.assertEqual(poses[0], poses[1])
        # Część, która czeka na poprawkę, czeka dalej, u mnie i na półce.
        self.assertEqual([bool(c.approved) for c in clips], [True, False])
        self.assertEqual([c.needs_fix for c in clips], [False, True])
        figure.refresh_from_db()
        self.assertTrue(figure.approved)
        self.assertEqual(figure.data["flyers"][0]["clipId"], flown.slug)
        # Drugi raz nic nie przybywa.
        count = [m.objects.count() for m in (Pose, Clip, Formation, Sequence)]
        self.assertEqual(self.review(sequence.slug, kind="sequences").json()["slug"], done["slug"])
        self.assertEqual([m.objects.count() for m in (Pose, Clip, Formation, Sequence)], count)

    def test_every_kind_of_record_can_be_reviewed(self):
        clip = self.client.post(
            "/api/clips/", {"label": "Tor", "data": flight(0)}, content_type="application/json"
        ).json()["slug"]
        figure = Formation(slug="f", label="F", author=self.rafal, data={
            "id": "f", "label": "F", "count": 1,
            "flyers": [{"clipId": clip, "offset": {"x": 0, "z": 0}, "dt": 0}]})
        figure.save()
        self.assertTrue(self.review("f", kind="formations").json()["approved"])
        figure.refresh_from_db()
        figure.label = "Inna nazwa"
        figure.save()
        self.assertTrue(figure.approved)
        figure.data["flyers"][0]["dt"] = 1
        figure.save()
        self.assertIsNone(figure.approved)

    def test_a_tool_token_cannot_review(self):
        slug = self.client.post(
            "/api/clips/", {"label": "Mój", "data": flight(0)}, content_type="application/json"
        ).json()["slug"]
        self.client.logout()
        token = Token.objects.create(user=self.rafal)
        res = self.review(slug, headers={"Authorization": f"Token {token.key}"})
        self.assertEqual(res.status_code, 403)
        self.assertIsNone(Clip.objects.get(slug=slug).approved)

    def test_a_broken_flight_is_refused_like_a_track(self):
        self.assertEqual(self.send(data=flight(0, "nie-ma-takiej")).status_code, 400)
        self.assertEqual(self.send(label="").status_code, 400)
        self.assertEqual(Clip.objects.count(), 0)

    def test_a_long_name_leaves_room_for_the_number(self):
        for x in range(3):
            self.assertEqual(self.send("S" * 120, flight(x)).status_code, 201)
        self.assertEqual(Clip.objects.count(), 3)

    def test_names_that_make_the_same_address_do_not_meet(self):
        self.send("S-1 Snake")
        self.assertEqual(self.send("S 1 snake", flight(1)).json()["label"], "S 1 snake · 2")

    def test_the_list_asks_for_authors_once(self):
        for x in range(4):
            self.send(data=flight(x))
        with self.assertNumQueries(4):  # sesja, konto, Tory, autorzy
            self.client.get("/api/clips/")


class AddDraftsTest(TestCase):
    """Pliki z repo wchodzą raz, przy wdrożeniu."""

    def run_with(self, items):
        with TemporaryDirectory() as folder, patch.object(add_drafts, "FILES", Path(folder)):
            (Path(folder) / "film").mkdir()
            for item in items:
                path = Path(folder) / "film" / f"{item['id']}.clips.json"
                path.write_text(json.dumps([item]), encoding="utf-8")
            err = StringIO()
            call_command("add_drafts", stdout=StringIO(), stderr=err)
            return err.getvalue()

    def test_every_file_comes_in_once_and_a_deleted_draft_stays_deleted(self):
        items = [
            {**flight(k), "id": f"s-{k}", "label": f"S-{k}", "eye": {"keys": []}} for k in (1, 2)
        ]
        self.run_with(items)
        self.assertEqual(sorted(Clip.objects.values_list("label", flat=True)), ["S-1", "S-2"])
        self.assertFalse(Clip.objects.filter(published=True).exists())
        Clip.objects.get(label="S-1").delete()
        self.run_with(items)
        self.assertEqual(list(Clip.objects.values_list("label", flat=True)), ["S-2"])

    def test_a_flight_already_sent_from_the_studio_is_not_doubled(self):
        add_draft("S-1 z pliku", flight(1))
        self.run_with([{**flight(1), "id": "s-1", "label": "S-1"}])
        self.assertEqual(Clip.objects.get().label, "S-1 z pliku")

    def test_a_draft_without_its_pose_waits_for_the_next_deploy(self):
        item = {**flight(0, "sit-fly"), "id": "s-3", "label": "S-3"}
        self.assertIn("sit-fly", self.run_with([item]))
        self.assertEqual(Clip.objects.count(), 0)
        boss = User.objects.create_user("boss")
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=boss)
        self.assertEqual(self.run_with([item]), "")
        self.assertEqual(Clip.objects.count(), 1)

    def test_a_pose_comes_in_before_the_flight_that_stands_in_it(self):
        pose = {**POSE_DATA, "id": "drzwi-hd", "name": "W drzwiach", "orientation": "door"}
        flown = {**flight(0, "drzwi-hd"), "id": "wejscie-hd", "label": "Wejście do head down"}
        with TemporaryDirectory() as folder, patch.object(add_drafts, "FILES", Path(folder)):
            (Path(folder) / "wejscie-hd.clips.json").write_text(json.dumps([flown]))
            (Path(folder) / "wejscie-hd.poses.json").write_text(json.dumps([pose]))
            for _ in range(2):
                err = StringIO()
                call_command("add_drafts", stdout=StringIO(), stderr=err)
                self.assertEqual(err.getvalue(), "")
            added = Pose.objects.get()
            self.assertEqual((added.slug, added.orientation, added.published),
                             ("drzwi-hd", "door", False))
            self.assertEqual(added.author.username, DRAFTS_USER)
            self.assertEqual(Clip.objects.get().label, "Wejście do head down")
            Clip.objects.all().delete()
            added.delete()
            call_command("add_drafts", stdout=StringIO())
            self.assertFalse(Pose.objects.exists() or Clip.objects.exists())

    def test_a_newer_flight_replaces_the_older_draft_in_place(self):
        old = {**flight(1), "id": "stary", "label": "Wzorzec S-1"}
        new = {**flight(2), "id": "wspolny", "label": "Wzorzec S-1", "replaces": "stary"}
        self.run_with([old])
        before = Clip.objects.get()
        self.run_with([new])
        after = Clip.objects.get()
        self.assertEqual((after.pk, after.slug), (before.pk, before.slug))
        self.assertEqual(after.data["waypoints"], new["waypoints"])
        self.assertNotIn("replaces", after.data)
        # Skasowany stary: nowy też nie wchodzi. Baza bez starego: wchodzi zwyczajnie.
        after.delete()
        self.run_with([{**new, "id": "wspolny-2", "replaces": "wspolny"}])
        self.assertFalse(Clip.objects.exists())
        self.run_with([{**new, "id": "wspolny-3", "replaces": "nieznany"}])
        self.assertEqual(Clip.objects.count(), 1)

    def test_drafts_from_the_repo_come_in(self):
        boss = User.objects.create_user("boss")
        files = add_drafts.FILES.rglob("*.clips.json")
        items = [item for file in files for item in json.loads(file.read_text(encoding="utf-8"))]
        own = {item["id"] for file in add_drafts.FILES.rglob("*.poses.json")
               for item in json.loads(file.read_text(encoding="utf-8"))}
        for slug in {w["poseId"] for i in items for w in i["waypoints"] if w.get("poseId")} - own:
            Pose.objects.create(slug=slug, name=slug, category="sit", author=boss, data=POSE_DATA)
        call_command("add_drafts", stdout=StringIO())
        self.assertEqual(Clip.objects.count(), len(items))
        self.assertEqual(Pose.objects.filter(author__username=DRAFTS_USER).count(), len(own))
        self.assertEqual(len({i["id"] for i in items}), len(items))
        # Figury i Sekwencje wskazują Tory po `id` z plików; drugie wdrożenie niczego nie dodaje.
        counts = (Formation.objects.count(), Sequence.objects.count())
        self.assertEqual(counts, (23, 1))
        self.assertEqual(Formation.objects.get(code="S-1", count=4).data["flyers"][1]["clipId"],
                         Clip.objects.get(label__startswith="Wzorzec S-1").slug)
        published = [m.objects.filter(published=True).exists() for m in (Clip, Formation, Sequence)]
        self.assertEqual(published, [False] * 3)
        Formation.objects.filter(code="S-1").delete()
        call_command("add_drafts", stdout=StringIO())
        self.assertFalse(Formation.objects.filter(code="S-1").exists())
