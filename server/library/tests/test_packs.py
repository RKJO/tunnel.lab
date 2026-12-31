"""Paczka szkiców: jeden plik z telefonu albo z narzędzia → Pozycje, Tory, Figury, Sekwencje."""
import json

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token

from library.drafts import DRAFTS_USER, drafts_author
from library.models import AddedDraft, Clip, Formation, Pose, Sequence
from library.tests.test_validate import POSE_DATA

POSE = {**POSE_DATA, "id": "drzwi", "name": "W drzwiach", "orientation": "door"}


def flight(x=0.0, **more):
    point = {"t": 0, "at": {"x": x, "y": 1, "z": 0}, "poseId": "drzwi"}
    return {"id": "v-1", "label": "V-1", "waypoints": [point], "eye": {"keys": []}, **more}


FIGURE = {"id": "v-1-figura", "label": "V-1", "count": 1, "group": "vertical", "code": "V-1",
          "disciplines": ["dynamic"], "flyers": [{"clipId": "v-1", "offset": {"x": 0, "z": 0}}]}
SEQUENCE = {"id": "runda", "label": "Runda", "count": 1, "steps": [{"figure": "v-1-figura"}]}


class PackTest(TestCase):
    def setUp(self):
        self.rafal = User.objects.create_superuser("rafal", "r@example.com", "haslo")
        self.client.force_login(self.rafal)

    def send(self, pack, check=False, code=200, **headers):
        res = self.client.post("/api/drafts/" + ("?check=1" if check else ""), json.dumps(pack),
                               content_type="application/json", headers=headers)
        self.assertEqual(res.status_code, code, res.content)
        return res.json()

    def what(self, pack, **options):
        return [(i["kind"], i["what"]) for i in self.send(pack, **options)["items"]]

    def test_everything_in_one_file_in_any_order(self):
        rows = self.send([SEQUENCE, FIGURE, flight(), POSE])["items"]
        self.assertEqual([(r["kind"], r["what"]) for r in rows],
                         [("pose", "new"), ("clip", "new"), ("figure", "new"), ("sequence", "new")])
        pose, clip = Pose.objects.get(), Clip.objects.get()
        figure, sequence = Formation.objects.get(), Sequence.objects.get()
        self.assertEqual(clip.data["waypoints"][0]["poseId"], pose.slug)
        self.assertEqual(figure.data["flyers"][0]["clipId"], clip.slug)
        self.assertEqual(sequence.data["steps"][0]["figure"], figure.slug)
        self.assertEqual([d.slug for d in figure.disciplines.all()], ["dynamic"])
        for record in (pose, clip, figure, sequence):
            self.assertEqual((record.author.username, record.published), (DRAFTS_USER, False))
        self.assertNotIn("eye", clip.data)
        self.assertEqual((rows[1]["number"], rows[1]["link"]),
                         (f"T{clip.pk}", f"?track={clip.slug}"))

    def test_checking_changes_nothing(self):
        self.assertEqual(self.what([POSE, flight()], check=True),
                         [("pose", "new"), ("clip", "new")])
        self.assertFalse(Pose.objects.exists() or Clip.objects.exists())

    def test_the_same_id_again_is_a_new_version_of_the_same_record(self):
        self.send([POSE, flight(), FIGURE])
        clip = Clip.objects.get()
        clip.label, clip.approved = "Moja nazwa", "2026-12-30T12:00:00Z"
        clip.save()
        self.assertEqual(self.what([POSE, flight()]), [("pose", "same"), ("clip", "same")])
        self.assertEqual(self.what([flight(0.5)]), [("clip", "changed")])
        after = Clip.objects.get()
        self.assertEqual((after.pk, after.slug, after.label), (clip.pk, clip.slug, "Moja nazwa"))
        self.assertEqual(after.data["waypoints"][0]["at"]["x"], 0.5)
        self.assertIsNone(after.approved)
        self.assertEqual(Formation.objects.get().data["flyers"][0]["clipId"], after.slug)

    def test_a_new_version_waits_for_review_and_leaves_the_approved_copy_alone(self):
        self.send([POSE, flight()])
        draft = Clip.objects.get()
        own = self.client.post(f"/api/clips/{draft.slug}/review/", {"state": "approved"},
                               content_type="application/json").json()
        self.assertEqual(self.what([flight(0.5)]), [("clip", "changed")])
        draft.refresh_from_db()
        self.assertEqual((draft.approved, draft.needs_fix), (None, False))
        copy = Clip.objects.get(slug=own["slug"])
        self.assertEqual((copy.author, copy.data["waypoints"][0]["at"]["x"]), (self.rafal, 0.0))
        self.assertTrue(copy.approved)

    def test_records_of_the_library_are_pointed_at_by_number_or_slug(self):
        self.send([POSE, flight()])
        clip = Clip.objects.get()
        by = [{**FIGURE, "id": n, "flyers": [{**FIGURE["flyers"][0], "clipId": ref}]}
              for n, ref in (("a", f"t{clip.pk}"), ("b", clip.slug))]
        self.assertEqual(self.what(by), [("figure", "new")] * 2)
        self.assertEqual({f.data["flyers"][0]["clipId"] for f in Formation.objects.all()},
                         {clip.slug})
        # Ta sama nazwa to nie ten sam rekord.
        self.assertEqual(sorted(Formation.objects.values_list("label", flat=True)),
                         ["V-1", "V-1 · 2"])

    def test_replaces_only_a_draft(self):
        self.send([POSE])
        old = Clip.objects.create(slug="stary", label="Stary", author=drafts_author(),
                                  data={"id": "stary", "waypoints": flight(9)["waypoints"]})
        mine = Clip.objects.create(slug="moj", label="Mój", author=self.rafal,
                                   data={"id": "moj", "waypoints": flight(1)["waypoints"]})
        self.assertEqual(self.what([flight(2, id="n", replaces=f"T{old.pk}")]),
                         [("clip", "changed")])
        old.refresh_from_db()
        self.assertEqual(old.data["waypoints"][0]["at"]["x"], 2)
        rows = self.send([flight(3, id="m", replaces=f"T{mine.pk}")])["items"]
        self.assertEqual(rows[0]["what"], "skipped")
        self.assertIn("podmienić", rows[0]["why"])
        mine.refresh_from_db()
        self.assertEqual(mine.data["waypoints"][0]["at"]["x"], 1)

    def test_a_flight_that_came_another_way_is_not_doubled(self):
        self.send([POSE])
        pose = Pose.objects.get().slug
        point = {**flight(4)["waypoints"][0], "poseId": pose}
        old = Clip.objects.create(slug="s-1", label="S-1 z repo", author=drafts_author(),
                                  data={"id": "s-1", "waypoints": [point]})
        self.assertEqual(self.what([flight(4)]), [("clip", "same")])
        self.assertEqual(self.what([flight(5)]), [("clip", "changed")])  # już po `id`
        self.assertEqual(Clip.objects.get().pk, old.pk)

    def test_a_draft_from_the_repo_gets_its_next_version(self):
        self.send([POSE])
        old = Clip.objects.create(slug="v-1", label="V-1", author=drafts_author(),
                                  data={"id": "v-1", "waypoints": flight(4)["waypoints"]})
        AddedDraft.objects.create(file_id="plik-v-1")
        self.assertEqual(self.what([flight(5, id="plik-v-1")]), [("clip", "changed")])
        self.assertEqual(Clip.objects.get().pk, old.pk)

    def test_a_record_that_cannot_come_in_says_why_and_the_rest_does(self):
        broken = {**FIGURE, "id": "zla", "label": "Zła", "count": 3}
        rows = self.send([POSE, flight(), broken, SEQUENCE])["items"]
        self.assertEqual([r["what"] for r in rows], ["new", "new", "skipped", "skipped"])
        self.assertTrue(rows[2]["why"])
        self.assertIn("nie ma Figury „v-1-figura”", rows[3]["why"])
        two = {**SEQUENCE, "count": 2}
        self.assertIn("liczbę flyerów", self.send([FIGURE, two])["items"][1]["why"])

    def test_a_deleted_draft_comes_back_when_sent_again(self):
        self.send([POSE, flight()])
        Clip.objects.all().delete()
        self.assertEqual(self.what([flight()]), [("clip", "new")])

    def test_files_that_are_not_a_pack(self):
        for pack in ([], {}, "tekst", [1], [{"label": "x"}], [{"waypoints": []}], [flight()] * 301,
                     [flight(id=5)]):
            self.assertIn("detail", self.send(pack, code=400))
        self.assertEqual(self.what({"poses": [POSE], "clips": [flight()]}),
                         [("pose", "new"), ("clip", "new")])

    def test_who_may_send(self):
        self.client.logout()
        self.send([POSE], code=403)
        for name, code in (("ola", 403), (DRAFTS_USER, 200)):
            user = User.objects.get_or_create(username=name)[0]
            token = Token.objects.create(user=user)
            self.send([POSE], code=code, Authorization=f"Token {token.key}")
