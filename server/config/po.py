"""
`.po` → `.mo` bez GNU gettext: `msgfmt` nie ma ani lokalnie, ani na hostingu, a `compilemessages`
Django woła właśnie jego. Obsługuje to, czego używa projekt: msgid/msgstr (też wielolinijkowe),
`#, fuzzy` pomijane jak w msgfmt. Liczby mnogiej nie ma — `msgid_plural` wywróci parser głośno.
"""
import ast
import struct


def parse_po(text):
    """Słownik msgid → msgstr; puste i niepewne (`fuzzy`) tłumaczenia wypadają."""
    catalog, entry, fuzzy, key = {}, {}, False, None

    def flush():
        nonlocal entry, fuzzy
        if entry.get("msgstr") and not fuzzy:
            catalog[entry["msgid"]] = entry["msgstr"]
        entry, fuzzy = {}, False

    for raw in [*text.splitlines(), ""]:
        line = raw.strip()
        if not line or line.startswith("#"):
            if "msgstr" in entry:
                flush()
            if line.startswith("#,") and "fuzzy" in line:
                fuzzy = True
            continue
        if line.startswith(("msgid ", "msgstr ")):
            key, _, line = line.partition(" ")
            if key == "msgid" and "msgstr" in entry:
                flush()
            entry[key] = ""
        entry[key] += ast.literal_eval(line)
    return catalog


def mo_bytes(catalog):
    """Format GNU .mo (jak Tools/i18n/msgfmt.py z CPythona): nagłówek, dwie tablice, napisy."""
    keys = sorted(catalog)
    ids = strs = b""
    offsets = []
    for key in keys:
        k, v = key.encode(), catalog[key].encode()
        offsets.append((len(ids), len(k), len(strs), len(v)))
        ids += k + b"\0"
        strs += v + b"\0"
    start = 7 * 4 + 16 * len(keys)
    ktable = b"".join(struct.pack("ii", n, start + o) for o, n, _, _ in offsets)
    vtable = b"".join(struct.pack("ii", n, start + len(ids) + o) for _, _, o, n in offsets)
    header = struct.pack("Iiiiiii", 0x950412DE, 0, len(keys), 7 * 4, 7 * 4 + 8 * len(keys), 0, 0)
    return header + ktable + vtable + ids + strs
