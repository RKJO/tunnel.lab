"""Baza wiedzy: PDF i .md w docs/indoor-skydiving. Wymaga playwright (Chrome) i pandoc."""
import html
import re
import subprocess
import sys
from pathlib import Path

TU = Path(__file__).parent
CEL = TU.parents[1] / "indoor-skydiving"
sys.dont_write_bytecode = True
import dane as d
e = lambda x: html.escape(str(x)) if x not in (None, "") else ""
def tab(head, rows, w=None, cls=""):
    cg = "<colgroup>" + "".join(f'<col style="width:{x}%">' for x in w) + "</colgroup>" if w else ""
    return f'<table class="{cls}">{cg}<thead><tr>' + "".join(f"<th>{h}</th>" for h in head) + "</tr></thead><tbody>" + "".join("<tr>" + "".join(f"<td>{c if str(c).startswith('<') else e(c)}</td>" for c in r) + "</tr>" for r in rows) + "</tbody></table>"
link = lambda f, t=None: f'<a href="{f[1]}">{t or f[0]}</a>' if f else ""
ul = lambda *x: "<ul>" + "".join(f"<li>{i}</li>" for i in x) + "</ul>"
# tabela kątów z docs/pozycje.md, sekcja 4
sek = open(TU / "pozycje-katy.md", encoding="utf-8").read().split("## 4.")[1].split("## 5.")[0]
kat = [[c.strip().replace("**", "") for c in l.strip().strip("|").split("|")] for l in sek.splitlines() if l.startswith("|")]
kat = [kat[0]] + kat[2:]
kat = [[re.sub(r" ?\[(Ź/S|Ź|S)\]", lambda m: {"Ź": "", "Ź/S": "", "S": "*"}[m.group(1)], c).replace("–", "–") for c in r] for r in kat]
S = []
def h(n, t, *body): S.append((n, t, "".join(body)))
h("slownik", "Słownik",
  "<h3>Cztery poziomy w Labie</h3>", tab(["Pojęcie", "Co znaczy"], [["Pozycja", "Lecisz w miejscu: belly, back, head up, head down."], ["Tor", "Ruch jednej osoby w tej samej pozycji albo jej część w Figurze."], ["Figura", "Jeden lub kilka Torów granych razem: tranzycja, layout, formacja, element rundy. Figura bez Toru nie istnieje."], ["Sekwencja", "Figury jedna po drugiej, połączone konektorami."], ["Pula", "Zestaw Figur, z którego losuje się rundę."]], [18, 82]),
  "<h3>Ułożenie ciała według FAI (Dynamic 2026, Annex B)</h3>", tab(["Kod", "Nazwa", "Opis"], [["A-1", "Belly-down", "tułów poziomo, przodem do wiatru"], ["A-2", "Back-down", "tułów poziomo, plecami do wiatru"], ["A-3", "Sideways", "tułów poziomo, na boku; w Labie występuje tylko w przejściach"], ["A-4", "Head up (HU)", "tułów pionowo, głowa w górze; stopy poniżej kolan, kolana poniżej bioder, biodra poniżej barków"], ["A-5", "Head down (HD)", "tułów pionowo, głowa w dole; barki poniżej bioder, biodra poniżej kolan, kolana poniżej stóp"]], [9, 20, 71]),
  "<h3>Obroty</h3>", tab(["Kod", "Nazwa", "Opis"], [["C-1", "Flat turn", "obrót w poziomie na brzuchu albo na plecach"], ["C-2", "Pirouette", "obrót wokół osi głowa–stopy w pionie, w head up albo head down"], ["C-3", "Barrel roll", "obrót wokół osi głowa–stopy, gdy ciało leży poziomo"], ["C-4", "Cartwheel", "gwiazda: obrót bokiem przez głowę"], ["C-5", "Loop", "salto w przód lub w tył. Bottom loop: głową naprzód przez brzuch i pół salta w tył"], ["C-6", "Side loop", "salto w pozycji na boku"], ["C-7", "Twist", "śruba: salto, gwiazda albo obrót płaski połączony z obrotem wokół osi głowa–stopy"]], [9, 20, 71]),
  "<h3>Lot po okręgu</h3>", tab(["Pojęcie", "Opis"], [["Inface", "przód tułowia skierowany do środka okręgu, zwykle do środka tunelu"], ["Outface", "przód tułowia skierowany na zewnątrz, zwykle do ściany"], ["Carving (D-1)", "okrąg w poziomie"], ["Vertical orbit (D-2)", "okrąg w pionie"], ["Eagle", "orbita pionowa cały czas głową naprzód; half to 180°, full to 360°"], ["Reverse eagle", "to samo, ale stopami naprzód"]], [24, 76]))
h("ruch", "Jak powstaje ruch",
  "<p>W każdej pozycji działa ta sama zasada. Ruch bierze się z jednej z trzech rzeczy:</p>",
  ul("przesunięcia oporu między górną i dolną połową ciała: przód i tył,", "przechyłu barków albo kolan: obrót i lot na boki,", "zmiany powierzchni wystawionej na wiatr: góra i dół."),
  "<p>Zatrzymanie to krótki ruch przeciwny i powrót do pozycji neutralnej.</p>",
  "<p>Orientacyjne prędkości wiatru dla osoby 70 kg: belly około 190 km/h, sit około 215 km/h, pozycje szybkie około 245 km/h. Źródło jest nieoficjalne (Hurricane Factory).</p>")
h("pozycje", "Pozycje", tab(["Pozycja", "Jak wygląda", "Najczęstszy błąd", "Poziom IBA", "Film"], [[f"<b>{e(r[0])}</b>", r[5], r[6], r[7], link(r[9], "IBA")] for r in d.POZYCJE if r[0] != "Head down shelf (stall)"], [15, 43, 20, 15, 7]),
  "<p>Pozycja shelf (stall) z VFS pojawia się w źródłach tylko z nazwy.</p>",
  "<p>Stania nie opisuje żadne źródło jako osobnej pozycji. To faza szybkiego opadania w head up: nogi proste i złączone, ręce nad głową albo przy ciele.</p>",
  "<h3>Kąty do ustawiania postaci</h3><p>Biodro 0° to udo w linii tułowia, kolano 0° to prosta noga, bark 90° to ręka poziomo w bok, łokieć 0° to prosta ręka. Gwiazdka oznacza szacunek, a nie wartość ze źródła.</p>",
  tab(kat[0], kat[1:], [12, 15, 14, 14, 13, 12, 10, 10], "s"))
def tr(p): return [[r[1], r[6] or "do opisania", r[8], link(r[9], "IBA")] for r in d.TORY if r[0] == p]
h("tory", "Ruchy w każdej pozycji", *[f"<h3>{p}</h3>" + tab(["Ruch", "Co robi ciało", "Poziom IBA", "Film"], tr(p), [20, 53, 20, 7]) for p in ("Belly", "Back", "Head up", "Head down")])
h("tranzycje", "Tranzycje, salta, layouty i orbity", tab(["Figura", "Od → do", "Co robi ciało", "Poziom IBA", "Film"], [[f"<b>{e(r[0])}</b>", r[6], r[7] or "do opisania", r[8], link(r[9], "IBA")] for r in d.FIGURY], [23, 18, 36, 16, 7]))
nm = lambda pre: [[k, v, d.OD_DO[k], "tak" if k in d.INTER or (k == "S-8") else ""] for k, v in d.NAZWY.items() if k.startswith(pre)]
cz = lambda x: re.sub(r" ?(Osobny Tor dla każdej osoby\.|P1 przed P2 )", "", x)
h("dynamic", "Dynamic Speed",
  "<h3>Komora i linie</h3>", ul("Dwie linie Sideline leżą naprzeciw siebie, Centreline jest do nich pod kątem 90°.", "Ring wisi 2 m nad siatką. Komora ma co najmniej 4,25 m średnicy (przepisy 2025).", "Snake przecina Sideline sześć razy i Centreline trzy razy."),
  "<h3>Przebieg rundy</h3>", ul("<b>Solo:</b> wejście, Snake, przejście, Vertical, Mixer, przejście, ten sam Mixer drugi raz, wyjście.", "<b>2-way i 4-way:</b> wejście, potem Snake, przejście, Vertical, Mixer i przejście. Ta część leci trzy razy, za drugim razem w lustrze. Na końcu wyjście."),
  "<h3>Wymagania dla Verticali</h3>", ul("Każda osoba robi dwie pełne orbity wokół Ringu, czyli cztery razy przecina Sideline.", "Vertical zaczyna się i kończy w head down.", "Piruety 180° i 360° robi się nad płaszczyzną Ringu, w stronę od Start Sideline.", "W V-2, V-6 i V-8 każdy dwa razy przecina Centreline, w stałej kolejności: P1 przed P2, P2 przed P3, P3 przed P4."),
  "<h3>Kary</h3>", ul("Błąd we wzorze: 5 sekund.", "Pominięty wzór: 20 sekund."),
  "<h3>Snake</h3>", tab(["Kod", "Nazwa", "Od → do", "Intermediate"], nm("S-"), [12, 45, 25, 18]), "<p>S-7 i S-8 są tylko w Solo. S-8 należy tam do puli Intermediate. Obie to carving inface z piruetem 360° i zmianą kierunku przy każdym przecięciu Centreline: S-7 w head down, start w lewo; S-8 w head up, start w prawo.</p>",
  "<h3>Vertical</h3>", tab(["Kod", "Nazwa", "Od → do", "Intermediate"], nm("V-"), [12, 45, 25, 18]), "<p>V-8 jest w puli Solo 2026.</p>",
  "<h3>Mixer</h3>", tab(["Kod", "Nazwa", "Pozycja", "Intermediate"], nm("M-"), [12, 45, 25, 18]), "<p>M-2, M-6 i M-9 zaczynają się połową salta w tył do head up.</p>",
  "<h3>Przejścia, 2-way i 4-way</h3>", tab(["Kod", "Nazwa", "Opis"], [[k, d.NAZWY[k], cz(d.jak(k, 2)).replace("przez Sideline, przeciwnie", "P1 przed P2, przez Sideline, przeciwnie") if k == "ENT" else cz(d.jak(k, 2))] for k in ("ENT", "T-HD-SV", "T-HU-SV", "T-M-HD", "T-M-HU", "EXIT-HD", "EXIT-HU")], [13, 32, 55]),
  "<p>Między Verticalem a Mixerem przepisy nie opisują osobnego przejścia.</p>",
  "<h3>Przejścia Solo między dwoma lotami Mixera</h3>", tab(["Po Mixerze", "Przejście"], [["M-1, M-5, M-8", "bottom loop, przez środek, bottom loop"], ["M-2, M-6, M-9", "pół salta w tył przez środek, do head up"], ["M-3, M-7", "przez środek, potem bottom loop"], ["M-4", "bottom loop, potem przez środek"]], [30, 70]),
  "<p>Przed wyjściem: bottom loop po M-1, M-4, M-5 i M-8, po pozostałych nic. Drugi lot M-2, M-4, M-6 i M-9 ma w przepisach osobny opis. Wyjście: head down dookoła Ringu, dwa razy przez Sideline, dalszą stroną.</p>",
  "<p>Podział na Intermediate pochodzi z generatora dynamicflying.com. FAI w Solo ma tylko Open i Junior.</p>")
def pule(rows, n=None):
    a = [r for r in rows if "random" in r]; b = [r for r in rows if "blok" in r]
    return "<h3>Randomy</h3><p class='rnd'>" + " ".join(f"<span><b>{r[0].split('-', 1)[1]}</b> {e(r[1])}</span>" for r in a) + "</p><h3>Bloki</h3>" + tab(["Nr", "Formacja → formacja", "Obroty"], [[r[0].split("-", 1)[1], r[1], r[6]] for r in b], [8, 52, 40])
h("fs", "Formation Skydiving", "<p>Random to jedna formacja. Blok to formacja, obrót i druga formacja. Kształtów nie rysujemy: diagramy należą do USPA i są w przepisach pod linkiem w źródłach.</p>",
  "<h3>FS 2-way, pula AXIS 2023</h3><p>FAI nie ma puli 2-way. Nie wiemy, z jakiej losuje Flyspot. Formacje A–D są te same co w prostszej puli USPA Collegiate. M, N i O mają chwyt za stopę.</p>", pule(d.FS2),
  "<h3 class='nb'>FS 4-way, FAI 2026</h3>", ul("Runda to 5–6 punktowanych formacji, czas pracy 35 sekund, do 10 rund.", "W tunelu 14 stóp i większym lata się wszystkie 22 bloki. W tunelu 12 stóp: 3, 5, 6, 7, 9, 11, 14, 15, 16, 17, 18 i 21.", "Blok 1 to w 2026 Molar. Starsze listy mają tam Snowflake."), pule(d.FS4))
def vf(sek, t):
    r = [x for x in d.VFS2 if x[0].startswith(f"VFS2-{sek}-")]
    return f"<h3>{t}</h3><p class='rnd'>" + " ".join(f"<span><b>{x[0].split('-', 1)[1]}</b> {e(x[1])}</span>" for x in r) + "</p>"
h("vfs", "Vertical Formation Skydiving", "<h3>VFS 2-way, pula IBA i USIS 2023</h3>", ul("Rookie: tylko BB, 3–4 formacje w rundzie.", "Intermediate: rundy 1–2 z BB, dalej HU bez HU-3, 3–4 formacje.", "Advanced: rundy 1–2 z BB, dalej HU i HD bez pozycji zarezerwowanych dla Open, 4–5 formacji.", "Open: cała pula, 5–6 formacji.", "Czas pracy 35 sekund. Kody z cyfrą to bloki."), vf("BB", "BB: belly i back"), vf("HU", "HU: head up"), vf("HD", "HD: head down"),
  "<h3 class='nb'>VFS 4-way, FAI 2026</h3><p>Czas pracy 35 sekund. Blok 12 zmienił się w 2026.</p>", pule(d.VFS4))
h("iba", "Poziomy IBA", tab(["Poziom", "Co obejmuje"], [["Flyer 1", "belly: pozycja neutralna, przód i tył, obroty, góra i dół, na boki, wejście i wyjście"], ["Back Flying 2", "back i te same ruchy, barrel roll, salta między belly a back, walking, knee flying"], ["Formation 2–4", "2-way, 3-way, 4-way"], ["Static 3", "head up i ruchy, back → head up, salto w przód, high speed control"], ["Static 4", "head down i ruchy, salta między head up a head down, 2-way VFS"], ["Dynamic 3", "front i back layout, wolny carving inface i outface, barrel roll"], ["Dynamic 4", "szybki carving, bottom loop, flares, carve switch w head up, 2-way w head up"], ["Static Pro", "eagle i reverse eagle, salto w tył w head up"], ["Dynamic Pro", "breakers, carve switch w head down"]], [22, 78]))
h("zrodla", "Źródła i luki", tab(["Źródło", "Co z niego jest", "Link"], [[r[0], r[1].replace("Karty ", "").replace("Karta ", ""), link(r[2])] for r in d.ZRODLA if r[2]], [32, 52, 16]),
  "<h3>Czego jeszcze nie wiemy</h3>", ul("Z jakiej puli FS 2-way losuje Flyspot.", "Jak dokładnie lecą breaker, flare, carve switch i tranzycja przez stopy. W tym, co przejrzeliśmy, są tylko nazwy.", "Jak wygląda shelf (stall) w VFS.", "Side slide w head down: nie ma go na liście IBA.", "Co mówią filmy i plany lekcji IBA. Nie oglądaliśmy ich jeszcze, a linki są z października 2026."),
  "<p>Opisy pozycji i ruchów to robocze tłumaczenia z IBA i USPA. Popraw je tak, jak uczysz.</p>")
toc = "<ol class='toc'>" + "".join(f'<li><a href="#{i}">{t}</a></li>' for i, t, _ in S) + "</ol>"
css = """@page{size:A4;margin:15mm 16mm 16mm;@bottom-right{content:counter(page);font:9pt 'DM Sans';color:#666}@bottom-left{content:'Indoor skydiving: baza wiedzy';font:9pt 'DM Sans';color:#666}}
*{box-sizing:border-box}body{font:11pt/1.45 'DM Sans',sans-serif;color:#161210;margin:0}h1{font:700 30pt/1.05 'DM Sans';margin:0 0 6pt}h2{font:700 20pt/1.1 'DM Sans';margin:0 0 10pt;padding-top:4pt;break-after:avoid}
section{margin-top:26pt}section.pg{break-before:page;margin-top:0}h3{font-size:12.5pt;margin:15pt 0 5pt;break-after:avoid}p{margin:0 0 7pt}ul{margin:0 0 8pt;padding-left:16pt}li{margin-bottom:2.5pt}a{color:#b9280f}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10pt;line-height:1.35;margin-bottom:8pt}th{text-align:left;border-bottom:1.5pt solid #161210;padding:3pt 7pt 3pt 0;vertical-align:bottom}td{border-bottom:.5pt solid #cfc8c2;padding:3.4pt 7pt 3.4pt 0;vertical-align:top;overflow-wrap:break-word}tr{break-inside:avoid}thead{display:table-header-group}
.s{font-size:9pt}.rnd span{display:inline-block;width:32.5%;padding:1.5pt 6pt 1.5pt 0;font-size:10.5pt;vertical-align:top}.rnd b{color:#b9280f}.toc{columns:2;margin:14pt 0 0;padding-left:18pt}.nb{margin-top:24pt}.lead{font-size:12.5pt;max-width:150mm}"""
PG = {"pozycje", "dynamic", "fs", "vfs"}
doc = f"<!doctype html><html lang='pl'><meta charset='utf-8'><title>Indoor skydiving: baza wiedzy</title><style>{css}</style><h1>Indoor skydiving: baza wiedzy</h1><p class='lead'>Pozycje, ruchy, tranzycje i pełne pule Dynamic, FS i VFS w jednym miejscu. Materiał do budowania biblioteki Tunnel Lab. Stan na 24 grudnia 2026.</p>{toc}" + "".join(f'<section id="{i}" class="{"pg" if i in PG else ""}"><h2>{t}</h2>{b}</section>' for i, t, b in S)
strona = CEL / "baza.html"
strona.write_text(doc, encoding="utf-8")
md = re.sub(r"<title>.*?</title>|<style>.*?</style>|</?colgroup>|<col [^>]*>|</?section[^>]*>| class=['\"][^'\"]*['\"]", "", doc)
md = re.sub(r"<span>(.*?)</span>", r"<br>\1", md)
md = re.sub(r"<td></td>", "<td>–</td>", md)
subprocess.run(["pandoc", "-f", "html", "-t", "gfm-raw_html", "--wrap=none", "-o", CEL / "baza-wiedzy.md"], input=md, text=True, check=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]); g = b.new_page(); g.goto(strona.as_uri()); g.wait_for_timeout(500)
    g.pdf(path=str(CEL / "indoor-skydiving-baza-wiedzy.pdf"), prefer_css_page_size=True, print_background=True, outline=True, tagged=True); b.close()
strona.unlink()
