"""Uwagi do rekordów: z telefonu, przez klucz albo plik do Claude i z powrotem w paczce szkiców."""
import json

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token

from library.drafts import DRAFTS_USER, drafts_author
from library.models import Clip, Formation, Note
from library.tests.test_packs import FIGURE, POSE, flight


class NotesTest(TestCase):
    def setUp(self):
        self.rafal = User.objects.create_superuser("rafal", "r@example.com", "haslo")
        self.client.force_login(self.rafal)
        self.post("/api/drafts/", [POSE, flight(), FIGURE], 200)
        self.clip = Clip.objects.get()

    def post(self, path, body, code=201, **headers):
        res = self.client.post(path, json.dumps(body), content_type="application/json",
                               headers=headers)
        self.assertEqual(res.status_code, code, res.content)
        return res.json()

    def add(self, code=201, **more):
        body = {"kind": "clips", "slug": self.clip.slug, "t": 3.2, "text": "Nogi za nisko",
                "view": "Centreline", **more}
        return self.post("/api/notes/", body, code)

    def state(self):
        self.clip.refresh_from_db()
        return bool(self.clip.approved), self.clip.needs_fix

    def test_a_note_keeps_the_moment_and_marks_the_record(self):
        self.client.post(f"/api/clips/{self.clip.slug}/review/", {"state": "todo"})
        note = self.add()
        self.assertEqual(
            (note["number"], note["name"], note["t"], note["text"], note["view"]),
            (f"T{self.clip.pk}", "V-1", 3.2, "Nogi za nisko", "Centreline"))
        self.assertEqual(self.state(), (False, True))
        self.assertEqual([n["id"] for n in self.client.get("/api/notes/").json()], [note["id"]])

    def test_bad_notes_are_refused(self):
        for bad in ({"text": "  "}, {"text": "x" * 1001}, {"text": 5}, {"t": "3"}, {"t": -1},
                    {"t": True}, {"kind": "pools"}):
            self.add(400, **bad)
        self.add(404, slug="nie-ma")
        self.assertFalse(Note.objects.exists())

    def test_who_sees_and_writes(self):
        note = self.add()
        self.client.force_login(User.objects.create_user("ola", password="x"))
        self.assertEqual(self.client.get("/api/notes/").json(), [])
        self.assertEqual(self.client.get("/api/notes/pack/").json(), {"notes": [], "records": []})
        self.add(403)
        self.assertEqual(self.client.delete(f"/api/notes/{note['id']}/").status_code, 403)
        self.post(f"/api/notes/{note['id']}/done/", {}, 403)
        self.client.logout()
        for path in ("/api/notes/", "/api/notes/pack/"):
            self.assertEqual(self.client.get(path).status_code, 403)

    def test_the_key_reads_and_answers_but_does_not_write(self):
        note = self.add()
        self.client.logout()
        key = {"Authorization": f"Token {Token.objects.create(user=drafts_author()).key}"}
        self.assertEqual(len(self.client.get("/api/notes/pack/", headers=key).json()["notes"]), 1)
        self.post("/api/notes/", {}, 403, **key)
        path = f"/api/notes/{note['id']}/"
        self.assertEqual(self.client.delete(path, headers=key).status_code, 403)
        done = self.post(f"{path}done/", {"reply": "Nogi niżej"}, 200, **key)
        self.assertEqual((bool(done["done"]), done["reply"]), (True, "Nogi niżej"))
        # Bez otwartych uwag rekord wraca do przejrzenia, a otwarta ponownie znów czeka.
        self.assertEqual(self.state(), (False, False))
        self.client.force_login(self.rafal)
        self.post(f"{path}done/", {"done": False}, 200)
        self.assertEqual(self.state(), (False, True))

    def test_the_file_for_claude_comes_back_as_a_pack_with_answers(self):
        figure = Formation.objects.get()
        note = self.add(kind="formations", slug=figure.slug)
        out = self.client.get("/api/notes/pack/")
        self.assertIn("uwagi.json", out["Content-Disposition"])
        pack = out.json()
        self.assertEqual(pack["notes"][0]["record"], "v-1-figura")
        self.assertEqual({r["id"] for r in pack["records"]}, {"drzwi", "v-1", "v-1-figura"})
        # Rekordy z pliku to gotowa paczka: niezmienione nic nie robią.
        same = self.post("/api/drafts/", pack["records"], 200)["items"]
        self.assertEqual({i["what"] for i in same}, {"same"})

        clip = next(r for r in pack["records"] if r["id"] == "v-1")
        clip["waypoints"][0]["at"]["x"] = 1
        clip["answers"] = {str(note["id"]): "Przesunięty o metr", "x": "śmieć", "999999": ""}
        self.post("/api/drafts/?check=1", [clip], 200)
        self.assertIsNone(Note.objects.get().done)
        self.assertEqual(self.post("/api/drafts/", [clip], 200)["items"][0]["what"], "changed")
        self.assertEqual(Note.objects.get().reply, "Przesunięty o metr")
        figure.refresh_from_db()
        self.assertFalse(figure.needs_fix)

    def test_approving_settles_the_notes_and_deleting_removes_them(self):
        self.add()
        self.post(f"/api/clips/{self.clip.slug}/review/", {"state": "approved"}, 200)
        self.assertIsNotNone(Note.objects.get().done)
        self.assertEqual(self.state(), (True, False))
        note = self.add()
        self.assertEqual(self.client.delete(f"/api/notes/{note['id']}/").status_code, 204)
        self.assertEqual(self.state(), (False, False))
        Formation.objects.all().delete()
        self.clip.delete()
        self.assertFalse(Note.objects.exists())

    def test_guests_get_no_notes_with_a_record(self):
        self.assertNotIn("notes", self.client.get(f"/api/clips/{self.clip.slug}/").json())
        self.assertEqual(self.clip.author.username, DRAFTS_USER)
