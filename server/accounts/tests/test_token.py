"""Klucz API (DRF token) obok sesji: narzędzia lokalne wgrywają szkice jako konto instruktora."""
from django.contrib.auth.models import User
from django.test import Client, TestCase
from rest_framework.authtoken.models import Token

from accounts.roles import set_role
from library.models import Clip, Formation, Pose
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA


class TokenApiTest(TestCase):
    def setUp(self):
        self.szkice = User.objects.create_user("szkice", "szkice@example.com", "haslo")
        self.other = User.objects.create_user("other", "other@example.com", "haslo")
        self.token = Token.objects.create(user=self.szkice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.other)
        # Bez ciasteczek, CSRF egzekwowany: klucz nie może go wymagać.
        self.http = Client(enforce_csrf_checks=True)

    def call(self, method, path, body=None, key=None):
        extra = {"HTTP_AUTHORIZATION": f"Token {key or self.token.key}"}
        return getattr(self.http, method)(
            path, body, content_type="application/json", **extra
        ) if body is not None else getattr(self.http, method)(path, **extra)

    def test_token_saves_an_unpublished_clip_as_its_user(self):
        res = self.call("post", "/api/clips/", {"label": "Z filmu", "data": CLIP_DATA})
        self.assertEqual(res.status_code, 201)
        clip = Clip.objects.get(slug=res.json()["slug"])
        self.assertEqual((clip.author, clip.published), (self.szkice, False))

    def test_token_cannot_change_or_delete_another_authors_clip(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.other, data=CLIP_DATA)
        put = self.call("put", "/api/clips/carving/", {"label": "X", "data": CLIP_DATA})
        self.assertEqual(put.status_code, 403)
        self.assertEqual(self.call("delete", "/api/clips/carving/").status_code, 403)
        self.assertEqual(Clip.objects.get().label, "Carving")

    def test_unknown_token_is_refused(self):
        # 403, nie 401: pierwsza klasa uwierzytelniania (Session) nie ma nagłówka
        # WWW-Authenticate, więc DRF zamienia 401 na 403 — tego kodu oczekuje front.
        res = self.call("post", "/api/clips/", {"label": "X", "data": CLIP_DATA}, key="nope")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(Clip.objects.count(), 0)

    def test_me_names_the_role(self):
        def role(**extra):
            return Client().get("/api/me/", **extra).json()["role"]

        self.assertEqual(role(HTTP_AUTHORIZATION=f"Token {self.token.key}"), "instructor")
        boss = User.objects.create_superuser("boss", "boss@example.com", "haslo")
        key = Token.objects.create(user=boss).key
        self.assertEqual(role(HTTP_AUTHORIZATION=f"Token {key}"), "admin")
        self.assertIsNone(role())
        for name, expected in (("editor", "editor"), ("staff", "staff")):
            user = User.objects.create_user(name, f"{name}@example.com", "haslo")
            if name == "editor":
                set_role(user, "editor")
            else:
                user.is_staff = True
                user.save()
            key = Token.objects.create(user=user).key
            self.assertEqual(role(HTTP_AUTHORIZATION=f"Token {key}"), expected)

    def test_session_post_without_csrf_is_still_refused(self):
        self.http.force_login(self.szkice)
        res = self.http.post("/api/clips/", {"label": "X", "data": CLIP_DATA},
                             content_type="application/json")
        self.assertEqual(res.status_code, 403)

    def test_admin_lists_tokens(self):
        User.objects.create_superuser("boss", "boss@example.com", "haslo")
        self.http.login(username="boss", password="haslo")
        res = self.http.get("/admin/authtoken/tokenproxy/")
        self.assertEqual(res.status_code, 200)

    def test_editor_cannot_open_token_admin(self):
        editor = User.objects.create_user("redaktor", "r@example.com", "haslo")
        set_role(editor, "editor")
        self.http.login(username="redaktor", password="haslo")
        self.assertEqual(self.http.get("/admin/authtoken/tokenproxy/").status_code, 403)
        self.assertEqual(self.http.get("/admin/authtoken/tokenproxy/add/").status_code, 403)

    def test_session_plus_token_header_without_csrf_is_refused(self):
        self.http.force_login(self.szkice)
        res = self.call("post", "/api/clips/", {"label": "X", "data": CLIP_DATA})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(Clip.objects.count(), 0)

    def test_token_create_lands_unpublished_even_when_asked_to_publish(self):
        res = self.call("post", "/api/clips/",
                        {"label": "Z filmu", "data": CLIP_DATA, "published": True})
        self.assertEqual(res.status_code, 201)
        self.assertFalse(Clip.objects.get(slug=res.json()["slug"]).published)

    def test_token_formation_does_not_publish_foreign_clip(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.other, data=CLIP_DATA)
        res = self.call("post", "/api/formations/",
                        {"label": "Duo", "data": FORMATION_DATA, "published": True})
        self.assertEqual(res.status_code, 201)
        self.assertFalse(Formation.objects.get().published)
        self.assertFalse(Clip.objects.get().published)

    def test_token_cannot_publish_own_record_by_patch_or_put(self):
        clip = Clip.objects.create(slug="mine", label="Mine", author=self.szkice, data=CLIP_DATA)
        patch = self.call("patch", "/api/clips/mine/", {"published": True})
        self.assertEqual(patch.status_code, 400)
        self.assertIn("szkice", patch.json()["detail"].lower())
        put = self.call("put", "/api/clips/mine/",
                        {"label": "Mine", "data": CLIP_DATA, "published": True})
        self.assertEqual(put.status_code, 400)
        clip.refresh_from_db()
        self.assertFalse(clip.published)

    def test_session_user_still_publishes(self):
        http = Client()
        http.force_login(self.szkice)
        res = http.post("/api/clips/", {"label": "Q", "data": CLIP_DATA, "published": True},
                             content_type="application/json")
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Clip.objects.get(slug=res.json()["slug"]).published)
