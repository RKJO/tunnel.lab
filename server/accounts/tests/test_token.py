"""Klucz API (DRF token) obok sesji: narzędzia lokalne wgrywają szkice jako konto instruktora."""
from django.contrib.auth.models import User
from django.test import Client, TestCase
from rest_framework.authtoken.models import Token

from library.models import Clip, Pose
from library.tests.test_validate import CLIP_DATA, POSE_DATA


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
