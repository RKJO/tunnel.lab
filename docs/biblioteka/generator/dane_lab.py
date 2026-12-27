"""Drzewo biblioteki do podglądu: podglad/dane.json z dane.py i sylwetki.json."""
import json
import sys
from pathlib import Path

TU = Path(__file__).parent
sys.dont_write_bytecode = True
import dane as d

EN_T = {"przód i tył": "Forward & Backward", "na boki": "Side Slide", "obroty": "Turns", "góra i dół": "Up & Down", "symulacja otwarcia": "Practice Pull", "delta": "Delta", "carving": "Carving", "flare": "Flare", "carving in-face": "In-Face Carving", "carving out-face": "Out-Face Carving", "carve switch": "Carve Switch"}
EN_F = {"Wejście na brzuchu": "Belly Entry", "Wyjście z brzucha": "Belly Exit", "Wejście na plecach": "Back Entry", "Wyjście z pleców": "Back Exit", "Belly → back, barrel roll": "Belly to Back Barrel Roll", "Back → belly, barrel roll": "Back to Belly Barrel Roll", "Belly → back, salto w tył": "Belly to Back, Back Flip", "Back → belly, salto w przód": "Back to Belly, Front Flip", "Tranzycja przez stopy": "Over the Feet Transition", "Back → head up": "Back to Head Up", "Head up, salto w przód": "Head Up Front Flip", "Head up → head down, przodem": "Head Up to Head Down, Front Flip", "Head up → head down, tyłem": "Head Up to Head Down, Back Flip", "Head down → head up, przodem": "Head Down to Head Up, Front Flip", "Head down → head up, tyłem": "Head Down to Head Up, Back Flip", "Barrel roll 360°": "Full Barrel Roll", "Head up, salto w tył": "Head Up Back Flip", "Breaker head up": "Head Up Breaker", "Breaker head down": "Head Down Breaker"}
def cz(x):  # usuń puste
    return {k: v for k, v in x.items() if v not in (None, "", [], False)}

# --- Pozycje: 4 główne, reszta pod nimi
ORI = {"Belly": "belly", "Back": "back", "Head up": "head-up", "Head down": "head-down"}
sil = json.load(open(TU / "sylwetki.json", encoding="utf-8"))
poz = {r[0]: r for r in d.POZYCJE}
def pozycja(k, sid, nazwa=None):
    r = poz[k]
    return cz(dict(n=nazwa or k, sid=sid, st="lib" if r[2] else "stu" if r[1] else "szkic" if sid else "brak", look=r[5], err=r[6], lvl=r[7],
                   film=r[9][1] if r[9] else None, note=r[10], rec=r[8] if r[8] != "brak" else None))
glowne = [("Belly", "Belly", "belly-neutral"), ("Back", "Back", "back-neutral"), ("Head up", "Head up (sit)", "sit-neutral"), ("Head down", "Head down", "head-down-neutral")]
WAR = {"Belly": [("Belly mantis", None)], "Back": [], "Head up": [("Knee fly", "head-up-knee-fly")],
       "Head down": [("Head down daffy", None), ("Head down shelf (stall)", None)]}
UKRYTE = {"Head down": [("Head down out-face", None)]}
BASE = {"belly-neutral", "back-neutral", "sit-neutral", "head-down-neutral", "door-neutral", "head-up-knee-fly"}
KTO_T = {"symulacja otwarcia": "d", "delta": "d", "flare": "t", "carve switch": "t"}
def tor(r):
    kto = "d" if (r[0], r[1]) == ("Head down", "na boki") else KTO_T.get(r[1], "s")
    ksz = {"przód i tył": "line", "na boki": "side", "obroty": "turn", "góra i dół": "updown", "symulacja otwarcia": "hold", "delta": "line", "flare": "flare"}.get(r[1], "circle")
    return cz(dict(n=r[1], en=EN_T[r[1]] if EN_T[r[1]].lower() != r[1] else None, st="stu" if r[2] else "brak", krok=r[5], body=r[6], sil=r[7], lvl=r[8], film=r[9][1] if r[9] else None, note=r[10], kto=kto, g=ksz))
P = []
for klucz, wiersz, sid in glowne:
    p = pozycja(wiersz, sid, klucz)
    p["tory"] = [tor(r) for r in d.TORY if r[0] == klucz]
    p["war"] = [pozycja(k, s) for k, s in WAR[klucz]]
    p["pom"] = [cz(dict(n=v["name"], sid=k, st="szkic")) for k, v in sil.items() if v["o"] == ORI[klucz] and k not in BASE]
    p["pom"] += [pozycja(k, s) for k, s in UKRYTE.get(klucz, [])]
    P.append(p)
P.append({**pozycja("Drzwi", "door-neutral"), "tory": [], "war": [], "pom": []})

# --- Figury
FIG = {}
def fig(key, **kw):
    FIG[key] = cz(kw)
    return key
KTO_N = {"Tranzycja przez stopy": "t", "Breaker head up": "t", "Breaker head down": "t", "Half eagle": "s", "Full eagle": "s", "Half reverse eagle": "s", "Full reverse eagle": "s"}
nauka = {}
for r in d.FIGURY:
    grupa = {"Wejście": "Wejścia i wyjścia", "Wyjście": "Wejścia i wyjścia", "Tranzycja": "Tranzycje", "Salto": "Salta", "Layout": "Layouty", "Dynamic": "Obroty i orbity"}[r[5]]
    nauka.setdefault(grupa, []).append(fig("N:" + r[0], n=r[0], en=EN_F.get(r[0]), c=1, od=r[6], how=r[7], lvl=r[8], film=r[9][1] if r[9] else None, note=r[10], krok=r[4],
        kto=KTO_N.get(r[0], "d"), st="brak", tory=[["P1", r[0], "nowy"]]))
P_ = lambda n: [f"P{i}" for i in range(1, n + 1)]
def tory_dyn(k, n):
    if k[0] == "S":
        return [[p, k, "z Solo" if p == "P1" else "wspólny", 0 if p == "P1" else i] for i, p in enumerate(P_(n))]
    if k[0] in "VM":
        if n == 2: return [["P1", f"{k} P1", "z Solo" if k[0] == "V" else "nowy"], ["P2", f"{k} P2", "nowy"]]
        return [["P1", f"{k} P1", "z 2-way"], ["P2", f"{k} P2", "z 2-way"], ["P3", f"{k} P1", "z 2-way", 1], ["P4", f"{k} P2", "z 2-way", 1]]
    if k in ("ENT", "EXIT-HD", "EXIT-HU"):
        return [[p, k, "nowy" if p == "P1" and n == 2 else "wspólny", 0 if p == "P1" else i] for i, p in enumerate(P_(n))]
    return [[p, f"{k} {p}" if n == 2 else f"{k} 4-way {p}", "nowy"] for p in P_(n)]
def grupa_dyn(k):
    return {"S": "Snake", "V": "Vertical", "M": "Mixer"}[k[0]] if k[1] == "-" and k[0] in "SVM" else "Wejście, przejścia, wyjście"
def dyn(rows, n, pre):
    g = {x: [] for x in ("Wejście, przejścia, wyjście", "Snake", "Vertical", "Mixer")}
    for r in rows:
        k = r[0]
        if n == 1:
            t = [["P1", k, "nowy"]] if k[0] == "S" else [["P1", f"{k} P1", "nowy"]] if k[0] == "V" else [["P1", f"{k} Solo", "nowy"]]
            kto = "s" if k in ("S-1", "S-3") else "d"
        else:
            t = tory_dyn(k, n)
            kto = "s" if k[1] == "-" and (k[0] == "S" or (n == 4 and k[0] in "VM")) else "d"
        g[grupa_dyn(k)].append(fig(f"{pre}:{k}", code=k, n=r[1], c=n, od=r[6], how=r[7], note=r[8], kl=r[5], kto=kto, st="brak", tory=t))
    return [[a, b] for a, b in g.items()]
def form(rows, n, pre, grupuj):
    g = {}
    for r in rows:
        k = r[0]
        blok = "blok" in r
        obr = r[6] if pre != "VFS2" else None
        FSnote = r[7] if pre != "VFS2" else None
        g.setdefault(grupuj(r), []).append(fig(f"{pre}:{k}", code=k, n=r[1], c=n, od="blok: formacja, obrót, formacja" if blok else "random: jedna formacja", how=("Obroty: " + obr + ".") if obr else None,
            note=FSnote, kl=("od klasy " + r[7]) if pre == "VFS2" else None, kto="d", st="brak", chwyt=True, tory=[[p, f"{k} {p}", "nowy"] for p in P_(n)]))
    return [[a, b] for a, b in g.items()]
rb = lambda r: "Randomy" if "random" in r else "Bloki"
F = [
    ["Nauka", "", [["", [[a, b] for a, b in nauka.items()]]]],
    ["Dynamic Speed", "", [["Solo", dyn(d.SOLO, 1, "D1")], ["2-way", dyn(d.DYN2, 2, "D2")], ["4-way", dyn(d.DYN4, 4, "D4")]]],
    ["Formation Skydiving", "", [["2-way", form(d.FS2, 2, "FS2", rb)], ["4-way", form(d.FS4, 4, "FS4", rb)]]],
    ["Vertical Formation Skydiving", "", [["2-way", form(d.VFS2, 2, "VFS2", lambda r: r[5].capitalize())], ["4-way", form(d.VFS4, 4, "VFS4", rb)]]],
]
# --- Sekwencje
def speed(pre, s, v, m):
    h = "HD" if s in ("S-1", "S-2", "S-5") else "HU"
    r = lambda mir: [[f"{pre}:{k}", mir] for k in (s, f"T-{h}-SV", v, m, f"T-M-{h}")]
    return [["Wejście", [[f"{pre}:ENT", 0]]], ["Runda 1", r(0)], ["Runda 2, w lustrze", r(1)], ["Runda 3", r(0)], ["Wyjście", [[f"{pre}:EXIT-{h}", 0]]]]
N = lambda *k: [["", [["N:" + x, 0] for x in k]]]
Z = lambda pre, *k: [["Przykładowe losowanie", [[f"{pre}:{pre}-{x}", 0] for x in k]]]
BR, BH = "Belly → back, barrel roll", "Back → head up"
S = [
    ["Nauka", [
        dict(n="Od brzucha do head down", c=1, st=N(BR, BH, "Head up → head down, przodem"), k=["back", "head up"]),
        dict(n="Belly → back → belly", c=1, st=N(BR, "Back → belly, barrel roll"), k=["back"]),
        dict(n="Belly → back → head up", c=1, st=N(BR, BH), k=["back"]),
        dict(n="Head up → head down → head up", c=1, st=N("Head up → head down, przodem", "Head down → head up, przodem"), k=["head down"]),
        dict(n="Back layout i tranzycja", c=1, st=N("Back layout", "Head down → head up, przodem"), k=["head down"], note="Layout zacznij i skończ w head down."),
        dict(n="Front layout i tranzycja", c=1, st=N("Front layout", "Head down → head up, przodem"), k=["head down"], note="Layout zacznij i skończ w head down."),
    ]],
    ["Rundy", [
        dict(n="Dynamic Solo: S-1, V-1, M-1", c=1, st=[["", [[f"D1:{k}", 0] for k in ("ENT", "S-1", "T-HD-SV", "V-1", "M-1", "T-MM-1", "M-1", "T-M-EXIT", "EXIT-HD")]]], note="Mixer leci dwa razy. Generator nie zna jeszcze Solo."),
        dict(n="Dynamic 2-way Intermediate: S-1, V-1, M-1", c=2, st=speed("D2", "S-1", "V-1", "M-1"), note="17 kroków, ale tylko 7 różnych Figur. Układa ją generator."),
        dict(n="Dynamic 2-way Open: S-2, V-2, M-3", c=2, st=speed("D2", "S-2", "V-2", "M-3"), note="Układa ją generator."),
        dict(n="Dynamic 4-way: S-1, V-1, M-1", c=4, st=speed("D4", "S-1", "V-1", "M-1"), note="Te same kody co w 2-way."),
        dict(n="FS 2-way", c=2, st=Z("FS2", "B", "4", "A"), fly=1),
        dict(n="FS 4-way", c=4, st=Z("FS4", "M", "7", "A", "16"), fly=1, note="6 punktowanych formacji: random liczy się raz, blok dwa razy."),
        dict(n="VFS 2-way", c=2, st=Z("VFS2", "BB-A", "BB-1", "BB-B"), fly=1),
        dict(n="VFS 4-way", c=4, st=Z("VFS4", "B", "3", "G"), fly=1),
    ]],
]
for _, l in S:
    for q in l:
        for _, st in q["st"]:
            for k, _m in st: assert k in FIG, k
assert len(FIG) == 278, len(FIG)
nowe = {}
for f in FIG.values():
    for t in f["tory"]:
        if t[2] == "nowy": nowe[t[1]] = f
base = sum(len(p["tory"]) for p in P); assert base == 28
def licz(pre): return len({t[1] for k, f in FIG.items() if k.startswith(pre + ":") for t in f["tory"] if t[2] == "nowy"})
kto = {k: sum(f["kto"] == k for f in FIG.values()) + sum(t["kto"] == k for p in P for t in p["tory"]) for k in "sdt"}
info = {"nowe": len(nowe), "nauka": licz("N"), "dyn": licz("D1") + licz("D2") + licz("D4"), "fs": licz("FS2") + licz("FS4"), "vfs": licz("VFS2") + licz("VFS4"), "kto": kto}
if __name__ == "__main__":
    used = {x for p in P for x in [p.get("sid")] + [w.get("sid") for w in p["war"] + p["pom"]] if x}
    json.dump({"P": P, "F": F, "S": S, "FIG": FIG, "SIL": {k: [v["v"], v["s"]] for k, v in sil.items() if k in used}}, open(TU.parent / "podglad/dane.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(info, [(p["n"], len(p["tory"]), len(p["war"]), len(p["pom"])) for p in P])
