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
import re
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(settings.BASE_DIR).parent / "schema"

# Nazwy typów JSON Schema po polsku — do komunikatu "type".
_NAZWY_TYPOW = {
    "string": "tekstu",
    "number": "liczby",
    "integer": "liczby całkowitej",
    "boolean": "wartości logicznej",
    "object": "obiektu",
    "array": "listy",
    "null": "wartości null (brak)",
}


def _nieznane_pola(e):
    znane = set(e.schema.get("properties", {}).keys())
    obce = sorted(set(e.instance) - znane)
    if len(obce) == 1:
        return f'nieznane pole "{obce[0]}"'
    return "nieznane pola: " + ", ".join(f'"{p}"' for p in obce)


def _zly_typ(e):
    oczekiwane = e.validator_value
    if isinstance(oczekiwane, str):
        oczekiwane = [oczekiwane]
    nazwy = [_NAZWY_TYPOW.get(t, t) for t in oczekiwane]
    return "oczekiwano " + " albo ".join(nazwy)


def _zly_enum(e):
    return "dozwolone wartości to " + ", ".join(str(v) for v in e.validator_value)


def _brak_wymaganego(e):
    # Nazwy brakującego pola nie ma w e.path ani w e.validator_value (to cała
    # lista required ze schematu) — jest tylko w tekście komunikatu jsonschema.
    dopasowanie = re.search(r"'([^']+)'", e.message)
    nazwa = dopasowanie.group(1) if dopasowanie else e.message
    return f'brakuje pola "{nazwa}"'


def _za_krotka_lista(e):
    if e.validator_value == 1:
        return "lista nie może być pusta"
    return f"lista musi mieć co najmniej {e.validator_value} elementów"


def _za_krotki_tekst(e):
    if e.validator_value == 1:
        return "nie może być puste"
    return f"musi mieć co najmniej {e.validator_value} znaków"


def _zaden_wariant(e):
    return "wartość nie pasuje do żadnego z dozwolonych wariantów"


# Tłumaczenia komunikatów jsonschema po słowie kluczowym walidatora
# (`e.validator`). Obejmuje słowa kluczowe, jakie faktycznie mogą wystąpić
# w pose.schema.json i clip.schema.json. Nieznane słowo kluczowe spada na
# surowy komunikat jsonschema — czytelny mniej, ale nigdy nie wywala KeyError.
_TLUMACZENIA = {
    "additionalProperties": _nieznane_pola,
    "type": _zly_typ,
    "enum": _zly_enum,
    "required": _brak_wymaganego,
    "minItems": _za_krotka_lista,
    "minLength": _za_krotki_tekst,
    "oneOf": _zaden_wariant,
}


def _komunikat(e):
    tlumacz = _TLUMACZENIA.get(e.validator)
    return tlumacz(e) if tlumacz else e.message


@lru_cache(maxsize=None)
def _validator(name):
    # ponytail: schemat wczytany raz na proces. Po `npm run schema` trzeba
    # zrestartować serwer — dev-serwer i tak przeładowuje się sam.
    schema = json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def _check(name, data):
    errors = sorted(_validator(name).iter_errors(data), key=lambda e: list(e.path))
    if errors:
        raise ValidationError(
            [f"{'/'.join(str(p) for p in e.path) or '(korzeń)'}: {_komunikat(e)}" for e in errors]
        )


def validate_pose(data):
    _check("pose.schema.json", data)


def validate_clip(data):
    _check("clip.schema.json", data)
