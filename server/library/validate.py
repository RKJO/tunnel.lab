"""
Data-shape gate.

`schema/*.json` is GENERATED from `src/poses/joints.js` (`npm run schema`),
so server-side validation and what the client can actually draw must never
drift apart. This is the only place in the project that reads those files.

Without this gate, a typo in a joint name entered through the admin panel
would make it into the database and only blow up the app later, in someone
else's browser, when `definePose` throws.
"""
import json
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(settings.BASE_DIR).parent / "schema"


@lru_cache(maxsize=None)
def _validator(name):
    # ponytail: schema loaded once per process. After `npm run schema` the
    # server needs a restart — the dev server reloads itself anyway.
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
