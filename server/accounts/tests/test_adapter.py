"""
Kto wchodzi jako instruktor.

Konta zakłada się w /admin, wpisując adres Gmail. Google nie ma prawa utworzyć
konta samo. Łączenie po adresie e-mail wolno zrobić WYŁĄCZNIE gdy Google
potwierdzi, że adres jest zweryfikowany — inaczej ktoś zakłada konto Google
z cudzym adresem i wchodzi jako instruktor.
"""
from django.contrib.auth.models import User
from django.test import TestCase

from accounts.adapter import InstructorAdapter, instructor_for


class InstructorForTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def test_known_verified_email_accepted(self):
        found = instructor_for({"email": "alice@example.com", "email_verified": True})
        self.assertEqual(found, self.alice)

    def test_email_match_is_case_insensitive(self):
        # UWAGA: brief podawał tu "ALA@Example.com" (literówka — "ala" != "alice",
        # więc test nie mógłby przejść niezależnie od wielkości liter). Poprawiono
        # na "ALICE@Example.com", zgodnie z self.alice z setUp. Zgłoszone w raporcie.
        self.assertEqual(
            instructor_for({"email": "ALICE@Example.com", "email_verified": True}), self.alice
        )

    def test_unknown_email_rejected(self):
        self.assertIsNone(instructor_for({"email": "obcy@example.com", "email_verified": True}))

    def test_unverified_email_rejected(self):
        # Kontrola negatywna i jednocześnie dziura, przed którą to broni:
        # bez tego warunku wystarczy konto Google z cudzym adresem.
        self.assertIsNone(instructor_for({"email": "alice@example.com", "email_verified": False}))

    def test_missing_email_rejected(self):
        self.assertIsNone(instructor_for({}))

    def test_inactive_account_rejected(self):
        self.alice.is_active = False
        self.alice.save()
        self.assertIsNone(instructor_for({"email": "alice@example.com", "email_verified": True}))

    def test_duplicate_email_is_rejected(self):
        # User.email nie ma unikalności — dwa konta na ten sam adres muszą
        # zablokować logowanie, a nie zgadywać, które z nich wpuścić.
        User.objects.create_user("alice2", "alice@example.com")
        self.assertIsNone(instructor_for({"email": "alice@example.com", "email_verified": True}))


class AdapterTest(TestCase):
    def test_signup_closed(self):
        self.assertFalse(InstructorAdapter().is_open_for_signup(None, None))

    def test_unknown_login_creates_no_user(self):
        before = User.objects.count()
        self.assertIsNone(instructor_for({"email": "obcy@example.com", "email_verified": True}))
        self.assertEqual(User.objects.count(), before)


class LocalSignupClosedTest(TestCase):
    """
    SOCIALACCOUNT_ONLY musi wyłączyć lokalną rejestrację formularzem —
    inaczej allowlista z instructor_for jest tylko jedną z dwóch dróg
    wejścia, a druga (allauth.account) nie ma żadnego sprawdzenia.
    """

    def test_local_signup_is_closed(self):
        before = User.objects.count()

        get_response = self.client.get("/accounts/signup/")
        self.assertEqual(get_response.status_code, 404)

        post_response = self.client.post(
            "/accounts/signup/",
            {
                "username": "haxor",
                "email": "haxor@example.com",
                "password1": "supersecret123",
                "password2": "supersecret123",
            },
        )
        self.assertEqual(post_response.status_code, 404)

        self.assertEqual(User.objects.count(), before)
