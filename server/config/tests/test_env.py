"""Wspólny `.env` frontu i backendu — patrz `config/env.py`."""
import os
from unittest import mock

from django.test import SimpleTestCase

from config.env import load_env, parse


class ParseTests(SimpleTestCase):
    def test_czyta_pary_pomijajac_komentarze_i_smieci(self):
        self.assertEqual(
            parse("# nagłówek\nA=1\n\nB = dwa\nBEZ_ZNAKU_ROWNOSCI\n"),
            {"A": "1", "B": "dwa"},
        )

    def test_zdejmuje_cudzyslowy_tak_jak_zrobilby_to_shell(self):
        # `set -a; . .env` w skrypcie deployu czyta ten sam plik i też je zdejmie —
        # gdyby Python ich zostawiał, hasło do bazy różniłoby się o dwa znaki.
        self.assertEqual(
            parse('DB_PASSWORD="taj ne"\nX=\'y\'\n'),
            {"DB_PASSWORD": "taj ne", "X": "y"},
        )

    def test_wartosc_moze_zawierac_znak_rownosci(self):
        self.assertEqual(parse("SECRET_KEY=a=b=c\n"), {"SECRET_KEY": "a=b=c"})


class LoadEnvTests(SimpleTestCase):
    def test_brak_pliku_nie_jest_bledem(self):
        # W CI i w kontenerze wszystko przychodzi zmiennymi środowiska.
        self.assertIsNone(load_env("/nie/ma/takiego/katalogu"))

    def test_czyta_plik_pietro_nad_projektem(self):
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".env").write_text("TUNNEL_TEST_A=z-pliku\n", encoding="utf-8")
            with mock.patch.dict(os.environ, {}, clear=False):
                os.environ.pop("TUNNEL_TEST_A", None)
                self.assertEqual(load_env(root / "server"), root / ".env")
                self.assertEqual(os.environ["TUNNEL_TEST_A"], "z-pliku")

    def test_zmienna_srodowiska_wygrywa_z_plikiem(self):
        # Inaczej `DEBUG=0 manage.py check --deploy` z jednej linijki przestałby
        # działać na maszynie, która ma `.env` z DEBUG=1.
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".env").write_text("TUNNEL_TEST_B=z-pliku\n", encoding="utf-8")
            with mock.patch.dict(os.environ, {"TUNNEL_TEST_B": "z-srodowiska"}):
                load_env(root / "server")
                self.assertEqual(os.environ["TUNNEL_TEST_B"], "z-srodowiska")
