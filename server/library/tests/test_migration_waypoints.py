"""
Migracja 0005: `keys` -> `waypoints` w zapisanych torach.

Cięcie jest twarde — klient nie czyta starego kształtu — a lokalna baza dev
była pusta, więc migracja przeszła na zero rekordach i nic o niej nie wiadomo.
Ten test daje jej rekord do przepisania: syntetyczny tor w STARYM kształcie,
wstawiony z pominięciem walidacji (`clean()` nie leci przy `objects.create`),
bo dokładnie tak wygląda dane sprzed migracji.

Kontrola negatywna jest tu ważniejsza niż zwykle: `reverse_code` to jedyna
droga powrotu, gdyby trzeba było cofnąć wersję aplikacji.
"""

from importlib import import_module

from django.contrib.auth.models import User
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase

_migration = import_module("library.migrations.0005_keys_to_waypoints")
forwards = _migration.Migration.operations[0].code
backwards = _migration.Migration.operations[0].reverse_code

OLD = {
    "id": "e2e-tor",
    "label": "Tor",
    "facing": "fixed",
    "keys": [
        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "poseId": "belly-neutral"},
        {"t": 1, "at": {"x": 0.5, "y": 1.4, "z": 0}},
    ],
}


def historical_apps():
    """
    Model HISTORYCZNY, stan sprzed 0005 — dokładnie to, co dostaje migracja.

    Nie zwykły `library.models.Clip`: ten ma własne `save()`, które woła
    `clean()` i walidację schematem. Schemat wymaga już `waypoints`, więc
    zapisanie przez niego toru w starym kształcie jest niemożliwe — i o to
    chodzi (twarde cięcie). Django zdejmuje custom `save()`/`clean()` z modeli
    historycznych, dlatego prawdziwa migracja przechodzi, a atrapa na żywym
    modelu wywalałaby się na walidacji, której w migracji nigdy nie ma.
    """
    executor = MigrationExecutor(connection)
    return executor.loader.project_state(("library", "0004_split_spine_segments")).apps


class MigracjaWaypointow(TestCase):
    def setUp(self):
        self.apps = historical_apps()
        self.Clip = self.apps.get_model("library", "Clip")
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.Clip.objects.create(
            slug="e2e-tor", label="Tor", author_id=self.alice.pk, data=dict(OLD)
        )

    def test_keys_staje_sie_waypoints(self):
        forwards(self.apps, None)
        data = self.Clip.objects.get().data
        self.assertNotIn("keys", data)
        self.assertEqual(data["waypoints"], OLD["keys"])

    def test_reszta_pol_zostaje_nietknieta(self):
        forwards(self.apps, None)
        data = self.Clip.objects.get().data
        self.assertEqual(data["id"], "e2e-tor")
        self.assertEqual(data["facing"], "fixed")
        # Kolejność pól zachowana — diff zapisanego toru ma dać się czytać.
        self.assertEqual(list(data), ["id", "label", "facing", "waypoints"])

    def test_cofniecie_wraca_do_keys(self):
        forwards(self.apps, None)
        backwards(self.apps, None)
        self.assertEqual(self.Clip.objects.get().data, OLD)

    def test_tor_bez_pola_zostaje_bez_zmian(self):
        """Kontrola negatywna: migracja nie dorabia pola tam, gdzie go nie było."""
        self.Clip.objects.create(
            slug="pusty", label="", author_id=self.alice.pk, data={"id": "pusty"}
        )
        forwards(self.apps, None)
        self.assertEqual(self.Clip.objects.get(slug="pusty").data, {"id": "pusty"})
