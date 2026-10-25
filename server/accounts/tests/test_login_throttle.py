from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings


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
    Za proxy REMOTE_ADDR to adres proxy. Licznik musi kluczowac po kliencie
    z X-Forwarded-For — inaczej pomylki jednej osoby blokuja wszystkich — ale
    tylko na tyle wpisow od konca, ile proxy jawnie zadeklarowano.
    """

    def setUp(self):
        cache.clear()
        User.objects.create_user("ala", "ala@example.com", "dobre-haslo")

    def attempt(self, forwarded_for=None):
        extra = {"HTTP_X_FORWARDED_FOR": forwarded_for} if forwarded_for else {}
        return self.client.post(
            "/login/", {"username": "ala", "password": "zle"}, **extra
        )

    @override_settings(TRUSTED_PROXIES=1)
    def test_clients_behind_proxy_have_separate_counters(self):
        for _ in range(10):
            self.attempt("10.0.0.1")
        self.assertEqual(self.attempt("10.0.0.1").status_code, 429)
        # Inny klient za tym samym proxy (ten sam REMOTE_ADDR) loguje sie dalej.
        self.assertEqual(self.attempt("10.0.0.2").status_code, 200)

    @override_settings(TRUSTED_PROXIES=1)
    def test_spoofed_prefix_does_not_evade_limit(self):
        # Kontrola negatywna: wpisy przed zaufanym hopem kontroluje klient.
        # Zmyslony prefiks nie daje swiezego licznika na kazda probe.
        for i in range(10):
            self.attempt(f"1.2.3.{i}, 10.0.0.9")
        self.assertEqual(self.attempt("9.9.9.9, 10.0.0.9").status_code, 429)

    @override_settings(TRUSTED_PROXIES=2)
    def test_two_hops_key_on_client_not_outer_proxy(self):
        # Klient -> LB -> nginx: XFF = "klient, adres-LB". Przy dwoch zaufanych
        # hopach liczy sie wpis klienta, a nie wspolny adres LB — inaczej
        # 10 pomylek jednej osoby blokowaloby wszystkich (wspolny licznik).
        for _ in range(10):
            self.attempt("10.0.0.1, 172.16.0.2")
        self.assertEqual(self.attempt("10.0.0.1, 172.16.0.2").status_code, 429)
        self.assertEqual(self.attempt("10.0.0.2, 172.16.0.2").status_code, 200)

    @override_settings(TRUSTED_PROXIES=0)
    def test_without_trusted_proxy_header_is_ignored(self):
        # Bez zaufanego proxy XFF w calosci pochodzi od klienta: zmyslony adres
        # na kazda probe nie moze omijac limitu liczonego po REMOTE_ADDR.
        for i in range(10):
            self.attempt(f"6.6.6.{i}")
        self.assertEqual(self.attempt("7.7.7.7").status_code, 429)

    @override_settings(TRUSTED_PROXIES=2)
    def test_fewer_entries_than_hops_falls_back_to_remote_addr(self):
        # Zadeklarowane 2 hopy, a XFF ma jeden wpis (albo zaden): zadanie nie
        # przyszlo cala zaufana sciezka, naglowek nie jest nic wart.
        for i in range(10):
            self.attempt(f"6.6.6.{i}")
        self.assertEqual(self.attempt().status_code, 429)


class LoggedInSkipsFormTest(TestCase):
    """Duży napis w stopce made4.pl prowadzi na /login/: zalogowany idzie od razu do studia."""

    def test_zalogowany_bez_formularza(self):
        self.client.force_login(User.objects.create_user("ala", password="x"))
        res = self.client.get("/login/?next=/")
        self.assertRedirects(res, "/", fetch_redirect_response=False)
