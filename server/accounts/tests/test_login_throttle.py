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


class ThrottleBehindProxyTest(TestCase):
    """
    Za nginx-em REMOTE_ADDR to adres proxy. Licznik musi kluczowac po kliencie
    z X-Forwarded-For — inaczej pomylki jednej osoby blokuja wszystkich.
    """

    def setUp(self):
        cache.clear()
        User.objects.create_user("ala", "ala@example.com", "dobre-haslo")

    def attempt(self, forwarded_for):
        return self.client.post(
            "/login/",
            {"username": "ala", "password": "zle"},
            HTTP_X_FORWARDED_FOR=forwarded_for,
        )

    def test_clients_behind_proxy_have_separate_counters(self):
        for _ in range(10):
            self.attempt("10.0.0.1")
        self.assertEqual(self.attempt("10.0.0.1").status_code, 429)
        # Inny klient za tym samym proxy (ten sam REMOTE_ADDR) loguje sie dalej.
        self.assertEqual(self.attempt("10.0.0.2").status_code, 200)

    def test_spoofed_first_entry_does_not_evade_limit(self):
        # Kontrola negatywna: pierwszy wpis XFF kontroluje klient. Liczy sie
        # OSTATNI (dopisany przez nasze proxy) — zmyslony prefiks nie daje
        # swiezego licznika na kazda probe.
        for i in range(10):
            self.attempt(f"1.2.3.{i}, 10.0.0.9")
        self.assertEqual(self.attempt("9.9.9.9, 10.0.0.9").status_code, 429)
