"""
Plan biblioteki → `src/data/catalogue.json`: wszystko, co ma w niej być, z numerem K, którym mówi się o brakującej rzeczy.

    python3 docs/biblioteka/generator/katalog.py

Numer raz nadany zostaje: skrypt czyta poprzedni plik i nowym wierszom daje następne. Treść poprawia się w `dane.py`.
Zapisuje też spis w bazie wiedzy (`docs/indoor-skydiving/spis-biblioteki.md`).
"""
import json
import sys
from pathlib import Path

TU = Path(__file__).parent
sys.path.insert(0, str(TU))
sys.dont_write_bytecode = True
import dane_lab as lab  # noqa: E402

ROOT = TU.parents[2]
PLIK = ROOT / "src/data/catalogue.json"
SPIS = ROOT / "docs/indoor-skydiving/spis-biblioteki.md"
KIND = {"Belly": "belly", "Back": "back", "Head up": "head-up", "Head down": "head-down"}
DZIAL = {"D1": "dynamic", "D2": "dynamic", "D4": "dynamic", "FS2": "fs", "FS4": "fs", "VFS2": "vfs", "VFS4": "vfs"}


def grupa(key, f, nazwa):
    code = f.get("code", "")
    if code[:2] in ("S-", "V-", "M-"):
        return {"S": "snake", "V": "vertical", "M": "mixer"}[code[0]]
    if key[:2] == "N:":
        if nazwa == "Wejścia i wyjścia":
            return "entry" if f["n"].startswith("Wejście") else "exit"
        return "transition" if nazwa == "Tranzycje" else "skill"
    if code.startswith("ENT"):
        return "entry"
    if code.startswith("EXIT"):
        return "exit"
    if code.startswith("T-"):
        return "transition"
    return "block" if f.get("od", "").startswith("blok") or code.split("-")[-1].isdigit() else "random"


def wiersze():
    for p in lab.P:
        kind = KIND.get(p["n"])
        for w in p["war"]:
            yield {"key": f"P:{w['n']}", "level": "poses", "kind": kind, "name": w["n"], "how": w.get("look"), "lvl": w.get("lvl"), "film": w.get("film")}
        for t in p["tory"]:
            yield {"key": f"T:{p['n']} {t['n']}", "level": "tracks", "kind": kind, "name": f"{p['n']}: {t['n']}", "how": t.get("body"), "note": t.get("note"), "lvl": t.get("lvl"), "film": t.get("film")}
    for _, _, ways in lab.F:
        for _, groups in ways:
            for nazwa, keys in groups:
                for key in keys:
                    f = lab.FIG[key]
                    pre = key.split(":")[0]
                    yield {"key": key, "level": "figures", "count": f["c"], "group": grupa(key, f, nazwa), "discipline": DZIAL.get(pre), "code": f.get("code"),
                           "name": f["n"], "from": f.get("od"), "how": f.get("how"), "note": f.get("note"), "lvl": f.get("lvl") or f.get("kl"), "film": f.get("film")}
    for rodzaj, lista in lab.S:
        for q in lista:
            dzial = next((d for w, d in (("Dynamic", "dynamic"), ("VFS", "vfs"), ("FS", "fs")) if q["n"].startswith(w)), None) if rodzaj == "Rundy" else None
            kroki = [lab.FIG[k].get("code") or lab.FIG[k]["n"] for _, st in q["st"] for k, _m in st]
            yield {"key": f"S:{q['n']}", "level": "sequences", "count": q["c"], "discipline": dzial, "name": q["n"], "how": ", ".join(kroki), "note": q.get("note")}


def main():
    stare = {r["key"]: r["id"] for r in json.loads(PLIK.read_text(encoding="utf-8"))} if PLIK.exists() else {}
    ostatni = max((int(i[1:]) for i in stare.values()), default=0)
    out = []
    for w in wiersze():
        if w["key"] not in stare:
            ostatni += 1
            stare[w["key"]] = f"K{ostatni}"
        out.append({"id": stare[w["key"]], **{k: v for k, v in w.items() if v not in (None, "")}})
    assert len({r["key"] for r in out}) == len(out)
    PLIK.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]\n", encoding="utf-8")
    SPIS.write_text(spis(out), encoding="utf-8")
    print({lvl: sum(r["level"] == lvl for r in out) for lvl in ("poses", "tracks", "figures", "sequences")})


def spis(rows):
    kom = lambda v: (v or "–").replace("|", "/")
    lines = [
        "# Spis biblioteki", "",
        "Wszystko, co ma być w bibliotece Laba, z numerem K. Po tym numerze mówimy o rzeczach, których jeszcze nie ma. Co znaczą poziomy:",
        "[Pozycja, Tor, Figura, Sekwencja](klasyfikacja.md). Co jest już zrobione, pokazuje Lab.", "",
        "Plik robi `docs/biblioteka/generator/katalog.py` z `dane.py`: poprawiaj tam, nie tutaj.", "",
    ]
    def tabela(tytul, wiersze, poziom="##"):
        lines.extend([f"{poziom} {tytul}", "", "| ID | Kod | Nazwa | Od → do |", "| --- | --- | --- | --- |"])
        lines.extend(f"| {r['id']} | {kom(r.get('code'))} | {kom(r['name'])} | {kom(r.get('from'))} |" for r in wiersze)
        lines.append("")
    lines.extend(["## Pozycje i Tory", "", "| ID | Poziom | Nazwa | Co robi ciało |", "| --- | --- | --- | --- |"])
    lines.extend(f"| {r['id']} | {'Pozycja' if r['level'] == 'poses' else 'Tor'} | {kom(r['name'])} | {kom(r.get('how'))} |" for r in rows if r["level"] in ("poses", "tracks"))
    lines.append("")
    fig = [r for r in rows if r["level"] == "figures"]
    tabela("Figury: nauka", [r for r in fig if "discipline" not in r])
    for dzial, nazwa in (("dynamic", "Dynamic Speed"), ("fs", "Formation Skydiving"), ("vfs", "Vertical Formation Skydiving")):
        for n in (1, 2, 4):
            own = [r for r in fig if r.get("discipline") == dzial and r["count"] == n]
            if own:
                tabela(f"Figury: {nazwa}, {'Solo' if n == 1 else f'{n}-way'}", own)
    lines.extend(["## Sekwencje", "", "| ID | Nazwa | Osób | Z czego |", "| --- | --- | --- | --- |"])
    lines.extend(f"| {r['id']} | {kom(r['name'])} | {r['count']} | {kom(r.get('how'))} |" for r in rows if r["level"] == "sequences")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    main()
