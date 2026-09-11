from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase


class LoginThrottleTest(TestCase):
    """
    Logowanie haslem ma limit prob. Konta w /admin maja hasla, a goly
    `LoginView` przyjmowal dowolna liczbe POST-ow — zgadywanie bez hamulca.
    """

    def setUp(self):
        cache.clear()
        User.objects.create_user("ala", "ala@example.com", "dobre-haslo")

    def attempt(self, password):
        return self.client.post("/login/", {"username": "ala", "password": password})

    def test_eleventh_failure_is_blocked(self):
        for _ in range(10):
            self.assertEqual(self.attempt("zle").status_code, 200)
        self.assertEqual(self.attempt("zle").status_code, 429)

    # Kontrola negatywna: po blokadzie nawet DOBRE haslo nie przechodzi — inaczej
    # limit bylby dekoracja, bo zgadujacy i tak trafilby w koncu.
    def test_block_applies_to_correct_password_too(self):
        for _ in range(10):
            self.attempt("zle")
        self.assertEqual(self.attempt("dobre-haslo").status_code, 429)

    def test_success_resets_counter(self):
        for _ in range(9):
            self.attempt("zle")
        self.assertEqual(self.attempt("dobre-haslo").status_code, 302)
        self.client.logout()
        for _ in range(10):
            self.assertEqual(self.attempt("zle").status_code, 200)
