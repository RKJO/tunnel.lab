"""
Bramka kształtu danych.

`schema/*.json` jest GENEROWANY z `src/poses/joints.js` (`npm run schema`),
więc walidacja po stronie serwera i to, co potrafi narysować klient, nie mają
prawa się rozjechać. To jedyne miejsce w projekcie czytające te pliki.

Bez tej bramki literówka w nazwie stawu wpisana w panelu admina przechodzi do
bazy i wywala aplikację dopiero w cudzej przeglądarce, bo `definePose` rzuca
wyjątkiem.
"""
import json
import os
from functools import cache
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from jsonschema import Draft202012Validator

# W repo schema/ leży obok server/ (BASE_DIR.parent). W kontenerze obraz buduje
# się tylko z server/, więc schema/ trzeba dokopiować pod inną ścieżkę — SCHEMA_DIR
# z env pozwala to wskazać jawnie, zamiast polegać na strukturze katalogów hosta.
SCHEMA_DIR = Path(os.environ.get("SCHEMA_DIR", str(Path(settings.BASE_DIR).parent / "schema")))


@cache
def _validator(name):
    # ponytail: schemat wczytany raz na proces. Po `npm run schema` trzeba
    # zrestartować serwer — dev-serwer i tak przeładowuje się sam.
    schema = json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def _check(name, data):
    errors = sorted(_validator(name).iter_errors(data), key=lambda e: list(e.path))
    if errors:
        raise ValidationError(
            [f"{'/'.join(str(p) for p in e.path) or '(root)'}: {e.message}" for e in errors]
        )


def validate_pose(data):
    _check("pose.schema.json", data)


def validate_clip(data):
    _check("clip.schema.json", data)


# `meta` Figury i Sekwencji to pochodzenie (film, odcinek), nie dane: klucz narzędzia (Token) nie ma
# wpychać tu dowolnie dużego JSON-a, który potem jedzie do każdego otwarcia biblioteki.
META_MAX_BYTES = 16_000


def _check_meta(data):
    if len(json.dumps(data.get("meta", {}), ensure_ascii=False).encode()) > META_MAX_BYTES:
        raise ValidationError([f"meta: larger than {META_MAX_BYTES} bytes"])


def validate_formation(data):
    _check("formation.schema.json", data)
    _check_meta(data)


def validate_sequence(data):
    _check("sequence.schema.json", data)
    _check_meta(data)


def validate_pool(data):
    _check("pool.schema.json", data)
