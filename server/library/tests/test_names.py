from django.test import SimpleTestCase
from django.utils import translation

from library.models import Clip, Formation, Pool, Pose, PoseKind


class NamesTest(SimpleTestCase):
    def test_polish_names(self):
        with translation.override("pl"):
            self.assertEqual(str(Pose._meta.verbose_name_plural), "Pozycje")
            self.assertEqual(str(Clip._meta.verbose_name_plural), "Tory")
            self.assertEqual(str(Formation._meta.verbose_name_plural), "Figury")
            self.assertEqual(str(PoseKind._meta.verbose_name_plural), "kategorie Pozycji")
            self.assertEqual(str(Pool._meta.verbose_name_plural), "Pule")
            self.assertEqual(
                str(Pose._meta.get_field("locked").verbose_name), "zablokowana przed usunięciem"
            )

    def test_english_names(self):
        with translation.override("en"):
            self.assertEqual(str(Clip._meta.verbose_name_plural), "tracks")
            self.assertEqual(
                str(Pose._meta.get_field("published").verbose_name), "visible to everyone"
            )
