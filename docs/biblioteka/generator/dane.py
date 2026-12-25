# Treść checklisty: jeden wiersz = jeden rekord w studiu.
T, F = True, False
YT = "https://www.youtube.com/watch?v="


def film(kod):
    return ("Film IBA", YT + kod) if kod else None


# ---------------------------------------------------------------- Pozycje
POZYCJE_HEAD = [
    "Pozycja", "Studio", "Biblioteka", "Social", "Do czego", "Jak wygląda",
    "Najczęstszy błąd", "Poziom IBA", "Rekord w studiu", "Wzór", "Uwagi",
]
POZYCJE = [
    ["Belly", T, T, F, "Początek nauki, AFF, FS",
     "Łuk z bioder, biodra najniżej. Ręce zgięte 90°, łokcie na wysokości oczu. Kolana na szerokość barków, lekko zgięte. Głowa w górze.",
     "Łuk z pleców zamiast z bioder, spięte barki.", "Flyer 1", "belly-neutral", film("YG6JhRacjfU"), None],
    ["Back", T, T, F, "Tranzycje, VFS 2-way",
     "Pudełko: tułów płaski, uda 90° do tułowia, golenie równolegle do siatki. Ręce w bok, łokcie 90°, dłonie w górę. Głowa lekko w tył.",
     "Stopy za wysoko.", "Back Flying 2", "back-neutral", film("7R0FsROU2bU"),
     "Popraw wskazówki w studiu: są takie same jak w Back Backward, czyli od lotu do tyłu."],
    ["Head up (sit)", T, T, F, "Dynamic, VFS",
     "Trzy razy 90°: biodra, kolana i ręce w bok na wysokości barków. Pięty pod kolanami, stopy płasko. Plecy proste, broda cofnięta.",
     "Otwarte biodra: uciekasz do przodu.", "Static 3", "sit-neutral", film("ma1_qTxn2QA"),
     "Popraw wskazówkę „ramiona nisko”: postać ma ręce na wysokości barków."],
    ["Head down", T, T, F, "Dynamic, VFS",
     "Tułów prosty i pionowo, ręce w linii barków, łokcie lekko zgięte. Nogi proste, szeroko na boki.",
     "Broda do klatki: lecisz do przodu. Głowa mocno w tył: lecisz do tyłu.", "Static 4",
     "head-down-neutral", film("FgK1un9MbLU"),
     "Wskazówki mówią o prostych nogach, a postać ma zgięte kolana. Zdecyduj, co zostaje."],
    ["Head down out-face", T, F, F, "Carving twarzą do ściany",
     "Nogi proste i złączone, ciało wydłużone, lekki łuk klatki.", None, "Dynamic 3", "hd-outface", None,
     "Opublikuj ją. Bez niej biblioteka nie pokazuje Twojego jedynego publicznego Toru."],
    ["Drzwi", T, F, F, "Początek wejścia, koniec wyjścia",
     "Stoisz w drzwiach, poza strugą. Stopy szeroko, kolana miękkie, wzrok w tunel.", None, None,
     "door-neutral", None, "Potrzebna, zanim nagrasz wejścia i wyjścia. W bibliotece lepiej ją ukryć."],
    ["Knee fly", F, F, F, "Przejście z belly na back",
     "Zgięty w pasie, nisko nad siatką. Kolana szeroko i blisko klatki, palce stóp na boki, ręce jakby obejmowały dużą piłkę.",
     None, "Back Flying 2", "head-up-knee-fly", film("CUMukbb4jp8"), "W studiu jest szkic do poprawy."],
    ["Head down daffy", F, F, F, "Nauka head down, VFS",
     "Jedna noga z przodu, druga z tyłu, oba kolana około 90°. Tułów i ręce jak w head down.", None, "Static 4",
     "brak", None, None],
    ["Belly mantis", F, F, F, "FS",
     "Jak belly, ale łokcie trochę poniżej barków i mocniej zgięte, dłonie bliżej siebie, klatka i głowa wyżej.",
     None, None, "brak", None, "Potrzebna dopiero przy FS."],
    ["Head down shelf (stall)", F, F, F, "VFS", "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa.", None, None,
     "brak", None, "Potrzebna dopiero przy VFS."],
]

# ------------------------------------------------------------------- Tory
TORY_HEAD = [
    "Pozycja", "Tor", "Studio", "Biblioteka", "Social", "Krok", "Co robi ciało",
    "Sylwetki na punktach", "Poziom IBA", "Wzór", "Uwagi",
]
AFF = "Z Twojej listy ćwiczeń przed AFF."
TORY = [
    ["Belly", "przód i tył", F, F, F, 1, "Przód: lekko prostujesz nogi. Tył: zginasz nogi, ręce idą do przodu.",
     "Belly Forward, Belly Backward", "Flyer 1", film("HVMWTRWnDC0"), None],
    ["Belly", "na boki", F, F, F, 1, "Kolano i łokieć po tej samej stronie opadają razem. Jeden z nich osobno daje obrót.",
     "Neutral Belly, kolano i łokieć ustaw na punkcie", "Flyer 1", film("m0vXVlzREOU"), None],
    ["Belly", "obroty", F, F, F, 1, "Przechylasz barki bez skłonu w bok, przeciwne kolano działa jak ster.",
     "Neutral Belly, barki i kolano ustaw na punkcie", "Flyer 1", film("LN_kPKMtHgw"), None],
    ["Belly", "góra i dół", F, F, F, 1, "Góra: spłaszczasz tułów. Dół: mocniejszy łuk, nadgarstki do barków, broda w górę.",
     "Belly Fly Up, Belly Fly Down", "Flyer 1", film("CaRpPHKutII"), None],
    ["Belly", "symulacja otwarcia", F, F, F, 1, "Prawa ręka sięga do uchwytu, lewa idzie nad głowę, łuk zostaje.",
     "Neutral Belly, ręce ustaw na punkcie", None, None, AFF],
    ["Belly", "delta", F, F, F, 1, "Ręce po skosie do tyłu, nogi wyprostowane: szybko do przodu.",
     "Belly Forward, ręce ustaw na punkcie", None, None, AFF],
    ["Back", "przód i tył", F, F, F, 1,
     "Przód, w stronę głowy: prostujesz nogi, stopy nisko, łokcie przy bokach. Tył, w stronę stóp: pięty do pośladków, ręce lekko nad głowę.",
     "Back Forward, Back Backward", "Back Flying 2", film("ptYqyClDjUE"), None],
    ["Back", "na boki", F, F, F, 1, "Dłoń od strony ruchu do dolnych żeber, łokieć w wiatr, druga ręka prosto w bok.",
     "Neutral Back, ręce ustaw na punkcie", "Back Flying 2", None, None],
    ["Back", "obroty", F, F, F, 1, "Kostki pokazują kierunek. Jedna ręka prosta, dłonią pod wiatr, druga zgięta nad głową.",
     "Neutral Back, ręce i kostki ustaw na punkcie", "Back Flying 2", film("vppANoWdAgY"), None],
    ["Back", "góra i dół", F, F, F, 1, "Góra: plecy płasko, ręce i nogi szerzej. Dół: ręce i kolana bliżej ciała.",
     "Back Fly Up, Back Fly Down", "Back Flying 2", film("VcUDWwqzx-Q"), None],
    ["Head up", "przód i tył", F, F, F, 2, "Przód: plecy pod wiatr. Tył: klatka pod wiatr. Pięty doprecyzowują ruch.",
     "Head Up Forward, Head Up Backward", "Static 3", film("PHxwDgXrCSg"), None],
    ["Head up", "na boki", F, F, F, 2, "Łokieć od strony ruchu ciągnie w dół, wnętrze uda tej samej nogi idzie pod wiatr.",
     "Neutral Head Up, łokieć i udo ustaw na punkcie", "Static 3", None, None],
    ["Head up", "obroty", F, F, F, 2, "Najpierw stopa w bok, potem łokcie: ten od strony obrotu w dół.",
     "Neutral Head Up, stopę i łokcie ustaw na punkcie", "Static 3", film("e4M9mC0Tp60"), None],
    ["Head up", "góra i dół", F, F, F, 2, "Góra: wnętrza nóg pod wiatr, nadgarstki poniżej barków. Dół: ręce nad barki, nogi węziej.",
     "Head Up Up, Head Up Down", "Static 3", film("6Ps6UULKqoc"), None],
    ["Head down", "przód i tył", F, F, F, 2, "Przód: prostujesz tylną nogę. Tył: prostujesz przednią. Głową sterujesz pochyleniem.",
     "Head Down Forward, Head Down Backward", "Static 4", film("NwBzRqWvvM4"), None],
    ["Head down", "na boki", F, F, F, 2, None, "Neutral Head Down", None, None,
     "IBA nie ma tego ruchu na liście dla head down. Opis musi być Twój."],
    ["Head down", "obroty", F, F, F, 2, "Podudzie przedniej nogi idzie pod wiatr.",
     "Neutral Head Down, nogę ustaw na punkcie", "Static 4", film("fw1QOchA6qI"), None],
    ["Head down", "góra i dół", F, F, F, 2, "Góra: nogi szerzej, ręce w bok, nie wyżej niż barki. Dół: nogi razem, ręce bliżej ciała.",
     "Head Down Up, Head Down Down", "Static 4", film("w1P0FWMxTgE"), None],
    ["Belly", "carving", F, F, F, 3, "Lot po okręgu, cały czas na brzuchu.", None, None, None, "Z naszego katalogu Figur."],
    ["Belly", "flare", F, F, F, 3, None, None, "Dynamic 4", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
    ["Back", "carving", F, F, F, 3, "Lot po okręgu, cały czas na plecach.", None, None, None, "Z naszego katalogu Figur."],
    ["Back", "flare", F, F, F, 3, None, None, "Dynamic 4", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
    ["Head up", "carving in-face", F, F, F, 3, "Lot po okręgu, twarzą do środka tunelu.", "Neutral Head Up",
     "Dynamic 3 wolno, 4 szybko", None, None],
    ["Head up", "carving out-face", F, F, F, 3, "Lot po okręgu, twarzą do ściany.", "Neutral Head Up",
     "Dynamic 3 wolno, 4 szybko", None, None],
    ["Head up", "carve switch", F, F, F, 3, None, None, "Dynamic 4", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
    ["Head down", "carving in-face", F, F, F, 3, "Lot po okręgu, twarzą do środka tunelu.", "Neutral Head Down",
     "Dynamic 3 wolno, 4 szybko", None, None],
    ["Head down", "carving out-face", T, F, F, 3,
     "Lot po okręgu, twarzą do ściany. Nogi złączone, ciało wydłużone, równy okrąg bez zatrzymań.", "hd-outface",
     "Dynamic 3 wolno, 4 szybko", None,
     "hd-outface-carving jest opublikowany, ale biblioteka go nie pokazuje: czeka na Pozycję hd-outface."],
    ["Head down", "carve switch", F, F, F, 3, None, None, "Dynamic Pro", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
]

# ----------------------------------------------------------------- Figury
FIGURY_HEAD = [
    "Figura", "Studio", "Biblioteka", "Social", "Krok", "Rodzaj", "Od → do", "Co robi ciało",
    "Poziom IBA", "Wzór", "Uwagi",
]
FIGURY = [
    ["Wejście na brzuchu", F, F, F, 1, "Wejście", "drzwi → belly", None, "Flyer 1", None, None],
    ["Wyjście z brzucha", F, F, F, 1, "Wyjście", "belly → drzwi", None, "Flyer 1", None, None],
    ["Wejście na plecach", F, F, F, 1, "Wejście", "drzwi → back", None, "Back Flying 2", None, None],
    ["Wyjście z pleców", F, F, F, 1, "Wyjście", "back → drzwi", None, "Back Flying 2", None, None],
    ["Belly → back, barrel roll", F, F, F, 1, "Tranzycja", "belly → back",
     "30–60 cm nad siatką. Kolejność: nogi, biodra, tułów. Nogi cały czas zgięte.", "Back Flying 2", film("qXftXn6KMq8"), None],
    ["Back → belly, barrel roll", F, F, F, 1, "Tranzycja", "back → belly",
     "Ta sama kolejność: nogi, biodra, tułów.", "Back Flying 2", film("g5sxJjlkbn4"), None],
    ["Belly → back, salto w tył", F, F, F, 1, "Tranzycja", "belly → back", "Idzie przez knee fly.", "Back Flying 2", None, None],
    ["Back → belly, salto w przód", F, F, F, 1, "Tranzycja", "back → belly",
     "Głowa w tył, łuk klatki, nogi zgięte. Nie podnoś głowy.", "Back Flying 2", None, None],
    ["Tranzycja przez stopy", F, F, F, 1, "Tranzycja", "belly ↔ back", None, "Back Flying 2", None,
     "W IBA: Over the Feet Transitions."],
    ["Back → head up", F, F, F, 2, "Tranzycja", "back → head up",
     "Pięty do siatki, między udem a tułowiem cały czas 90°, głowa i ręce w tył.", "Static 3", film("U0AOMPKObKQ"), None],
    ["Head up, salto w przód", F, F, F, 2, "Salto", "head up → head up",
     "Głowa między kolana, zwijasz się w kulę, ręce cały czas rozłożone.", "Static 3", film("sx4vvYp7-jg"), None],
    ["Head up → head down, przodem", F, F, F, 2, "Tranzycja", "head up → head down",
     "Obrót wokół pasa, wzrok na ścianie, zatrzymujesz wyprostem tylnej nogi.", "Static 4", film("bzowvwj0pBQ"), None],
    ["Head up → head down, tyłem", F, F, F, 2, "Tranzycja", "head up → head down",
     "Ręce i barki lekko w przód, wiatr podnosi nogi.", "Static 4", film("LEuNcQ86BQM"), None],
    ["Head down → head up, przodem", F, F, F, 2, "Tranzycja", "head down → head up",
     "Broda do klatki i salto w przód.", "Static 4", film("2Fa8AovLdjg"), None],
    ["Head down → head up, tyłem", F, F, F, 2, "Tranzycja", "head down → head up", None, "Static 4", film("rPkL4E-jpj8"), None],
    ["Front layout", F, F, F, 3, "Layout", "kończysz tak, jak zaczynasz",
     "Biodra w łuku, barki w przód, proste nogi napędzają obrót, broda w górze.", "Dynamic 3", film("fqqRkjROlGw"),
     "Sylwetka Front Layout jest w studiu jako szkic."],
    ["Back layout", F, F, F, 3, "Layout", "kończysz tak, jak zaczynasz",
     "Start głową przy ścianie, biodra w górę, głowa w tył. Klatkę i ręce otwierasz dopiero po pionie.", "Dynamic 3",
     film("S98wSLVQ9dM"), "Sylwetka Back Layout jest w studiu jako szkic. Ten ruch wraca w V-1."],
    ["Barrel roll 360°", F, F, F, 3, "Dynamic", "kończysz tak, jak zaczynasz", "Pełny obrót wokół osi głowa–stopy.", "Dynamic 3", None, None],
    ["Bottom loop", F, F, F, 3, "Dynamic", "kończysz w head down",
     "Głową naprzód przez brzuch, do tego pół salta w tył (definicja FAI).", "Dynamic 4", None, "Ten ruch wraca w V-7 i w przejściach z Mixera."],
    ["Head up, salto w tył", F, F, F, 3, "Salto", "head up → head up", None, "Static Pro", None, None],
    ["Half eagle", F, F, F, 3, "Dynamic", "head down → head up", "Pół okręgu w pionie, cały czas głową naprzód.", "Static Pro",
     film("1dfjgnLTr_I"), "Film pokazuje wersję 2-way."],
    ["Full eagle", F, F, F, 3, "Dynamic", "kończysz tak, jak zaczynasz", "Cały okrąg w pionie, głową naprzód.", "Static Pro", None, None],
    ["Half reverse eagle", F, F, F, 3, "Dynamic", "head up → head down", "Pół okręgu w pionie, stopami naprzód.", "Static Pro", None, None],
    ["Full reverse eagle", F, F, F, 3, "Dynamic", "kończysz tak, jak zaczynasz", "Cały okrąg w pionie, stopami naprzód.", "Static Pro", None, None],
    ["Breaker head up", F, F, F, 3, "Dynamic", None, None, "Dynamic Pro", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
    ["Breaker head down", F, F, F, 3, "Dynamic", None, None, "Dynamic Pro", None, "Opis do uzupełnienia: w tym, co przejrzałem, jest tylko nazwa."],
]

# ---------------------------------------------------------------- Dynamic
DYN_HEAD = ["Kod", "Nazwa", "Studio", "Biblioteka", "Social", "Klasa", "Od → do", "Jak nagrać", "Uwagi"]
NAZWY = {
    "S-1": "Head-down Inface Snake", "S-2": "Head-down Switching Snake", "S-3": "Head-up Inface Snake",
    "S-4": "Head-up Switching Snake", "S-5": "Head-down Mixed Snake", "S-6": "Head-up Mixed Snake",
    "S-7": "Head-down Inface 360 Snake", "S-8": "Head-up Inface 360 Snake",
    "V-1": "Back Layout", "V-2": "Butterfly", "V-3": "Classic", "V-4": "Head-down 360°", "V-5": "Head-up 360°",
    "V-6": "Crossing Classic", "V-7": "Bottom Loop", "V-8": "Crossing Layout",
    "M-1": "Head-down Inface Circles", "M-2": "Head-up Inface Circles", "M-3": "Mixed Circles",
    "M-4": "Reverse Mixed Circles", "M-5": "Head-down Shuffler", "M-6": "Head-up Shuffler", "M-7": "Mixed Shuffler",
    "M-8": "Head-down Inface Shuffler", "M-9": "Head-up Inface Shuffler",
    "ENT": "Wejście", "T-HD-SV": "Przejście HD Snake → Vertical", "T-HU-SV": "Przejście HU Snake → Vertical",
    "T-M-HD": "Przejście Mixer → HD", "T-M-HU": "Przejście Mixer → HU", "EXIT-HD": "Wyjście HD", "EXIT-HU": "Wyjście HU",
}
OD_DO = {
    "S-1": "HD → HD", "S-2": "HD → HD", "S-3": "HU → HU", "S-4": "HU → HU", "S-5": "HD → HU → HD", "S-6": "HU → HD → HU",
    "S-7": "HD → HD", "S-8": "HU → HU", **{f"V-{i}": "HD → HD" for i in range(1, 9)},
    "M-1": "HD", "M-2": "HD → HU", "M-3": "HD ↔ HU", "M-4": "HD ↔ HU", "M-5": "HD", "M-6": "HD → HU", "M-7": "HD ↔ HU",
    "M-8": "HD", "M-9": "HD → HU", "ENT": "drzwi → Snake", "T-HD-SV": "HD → HD", "T-HU-SV": "HU → HD",
    "T-M-HD": "Mixer → HD", "T-M-HU": "Mixer → HU", "EXIT-HD": "HD → drzwi", "EXIT-HU": "HU → drzwi",
}
PIERWSZA = ["ENT", "S-1", "T-HD-SV", "V-1", "M-1", "T-M-HD", "EXIT-HD"]
INTER = PIERWSZA + ["S-5", "V-3", "V-5", "V-7", "S-3", "T-HU-SV", "M-2", "M-6", "M-9", "T-M-HU", "EXIT-HU"]
DO_RUNDY = "Potrzebna do pierwszej pełnej rundy."
OPEN = ["S-2", "S-4", "S-6", "V-2", "V-4", "V-6", "V-8", "M-3", "M-4", "M-5", "M-7", "M-8"]
PIRUET = "Piruet 360°: punkty co 90° albo gęściej."
KRZYZ = {"V-2", "V-6", "V-8"}
HU_START = {"M-2", "M-6", "M-9"}


def jak(kod, n):
    osobno = "Osobny Tor dla każdej osoby."
    if kod == "ENT":
        return "P1 przed P2 przez Sideline, przeciwnie do zegara, prosto w Snake." if n == 2 else \
            "P1, P2, P3, P4 po kolei przez Sideline, przeciwnie do zegara, prosto w Snake."
    if kod[0] == "S":
        return "Tor z Solo, drugą osobę dodaj przez „Za liderem”." if n == 2 else "Tor z Solo, „Za liderem” dla czterech osób."
    if kod[0] == "V":
        if n == 4:
            return "Tory z 2-way, druga para z opóźnieniem."
        return "2 Tory, które się krzyżują, P1 przed P2. W każdym 2 pełne orbity." if kod in KRZYZ else \
            "Para: 1 albo 2 Tory. W każdym 2 pełne orbity."
    if kod[0] == "M":
        if n == 4:
            return "Tory z 2-way, druga para z opóźnieniem."
        return "2 Tory w przeciwne strony." + (" Na start pół salta w tył do HU." if kod in HU_START else "")
    return {
        "T-HD-SV": f"Cały czas HD, przez Centreline i Start Sideline. {osobno}",
        "T-HU-SV": f"HU przez Centreline, na Sideline do HD: nogami, przez plecy. {osobno}",
        "T-M-HD": f"Bottom loop przez Sideline do HD, potem inface carve przez Sideline i Centreline, zgodnie z zegarem. {osobno}",
        "T-M-HU": f"Głową przez brzuch do HU, tyłem przez Sideline i Centreline, zgodnie z zegarem. {osobno}",
        "EXIT-HD": "HD, inface carve w prawo przez Start Sideline, wyjście dalszą stroną.",
        "EXIT-HU": "HU, inface carve w lewo przez Start Sideline.",
    }[kod]


def dynamic(n):
    rows = []
    for klasa, kody in (("Intermediate", INTER), ("Open", OPEN)):
        for k in kody:
            rows.append([k, NAZWY[k], F, F, F, klasa, OD_DO[k], jak(k, n),
                         DO_RUNDY if k in PIERWSZA else PIRUET if k in ("V-4", "V-5") else None])
    return rows


DYN2, DYN4 = dynamic(2), dynamic(4)

ROBOCZY = "Kod roboczy: generator nie zna jeszcze Solo."
SOLO_JAK = {
    "ENT": "Dowolna pozycja, cały przelatujesz przez płaszczyznę Sideline.",
    "S-7": "HD inface, start w lewo. Na każdym przecięciu Centreline piruet 360° i zmiana kierunku.",
    "S-8": "HU inface, start w prawo. Na każdym przecięciu Centreline piruet 360° i zmiana kierunku.",
    "T-HD-SV": "Cały czas HD, przez Centreline, potem przez Start Sideline.",
    "T-HU-SV": "HU przez Centreline, na Sideline do HD: nogami, przez plecy.",
    "EXIT-HD": "HD dookoła Ringu, dwa razy przez Sideline, wyjście dalszą stroną.",
}
DWA = {"M-2", "M-4", "M-6", "M-9"}


def solo():
    def row(k, klasa):
        if k[0] == "S" and k not in SOLO_JAK:
            j, u = "1 Tor. Ten sam leci potem w 2-way i 4-way.", None
        elif k[0] == "V":
            j, u = "1 Tor, 2 pełne orbity.", PIRUET if k in ("V-4", "V-5") else None
        elif k[0] == "M":
            j, u = ("Pierwszy lot. Drugi ma osobny opis w przepisach.", None) if k in DWA else ("1 Tor, w rundzie leci dwa razy.", None)
        else:
            j, u = SOLO_JAK[k], PIRUET if k in ("S-7", "S-8") else None
        return [k, NAZWY[k], F, F, F, klasa, OD_DO[k], j, u]

    def drugi(k, klasa):
        return [f"{k}/2", f"{NAZWY[k]}, drugi lot", F, F, F, klasa, OD_DO[k].split(" ")[-1] if k in HU_START else OD_DO[k],
                "Drugi lot tego samego Mixera.", ROBOCZY]

    def mm(i, po, opis, klasa):
        return [f"T-MM-{i}", f"Przejście Mixer → Mixer po {po}", F, F, F, klasa, "Mixer → Mixer", opis, ROBOCZY]

    I, O = "Intermediate", "Open"
    rows = [row(k, I) for k in ("ENT", "S-1", "T-HD-SV", "V-1", "M-1")]
    rows += [
        mm(1, "M-1, M-5, M-8", "Bottom loop, przez środek, bottom loop.", I),
        ["T-M-EXIT", "Przejście Mixer → wyjście", F, F, F, I, "Mixer → HD",
         "Bottom loop po M-1, M-4, M-5 i M-8. Po pozostałych nie ma przejścia.", ROBOCZY],
        row("EXIT-HD", I),
    ]
    for r in rows:  # osiem Figur pierwszej rundy
        r[-1] = DO_RUNDY + (" " + r[-1] if r[-1] else "")
    rows += [row(k, I) for k in ("S-5", "V-3", "V-5", "V-7", "S-3", "S-8", "T-HU-SV")]
    for k in ("M-2", "M-6", "M-9"):
        rows += [row(k, I), drugi(k, I)]
    rows += [mm(2, "M-2, M-6, M-9", "Pół salta w tył przez środek, do HU.", I)]
    rows += [row(k, O) for k in ("S-2", "S-4", "S-6", "S-7", "V-2", "V-4", "V-6", "V-8", "M-3")]
    rows += [row("M-4", O), drugi("M-4", O)]
    rows += [row(k, O) for k in ("M-5", "M-7", "M-8")]
    rows += [
        mm(3, "M-3, M-7", "Przez środek, potem bottom loop.", O),
        mm(4, "M-4", "Bottom loop, potem przez środek.", O),
    ]
    return rows


SOLO = solo()

# --------------------------------------------------------------------- FS
FS_HEAD = ["Kod", "Nazwa", "Studio", "Biblioteka", "Social", "Rodzaj", "Obroty w bloku", "Uwagi"]
BEZ = "bez stopni na diagramie"


def pula(prefix, randomy, bloki, uwagi=None):
    uwagi = uwagi or {}
    rows = [[f"{prefix}-{k}", n, F, F, F, "random", None, uwagi.get(k)] for k, n in randomy]
    rows += [[f"{prefix}-{k}", n, F, F, F, "blok", o, uwagi.get(k)] for k, n, o in bloki]
    return rows


START_USPA = "Jest też w puli startowej USPA Collegiate."
FS2 = pula(
    "FS2",
    [("A", "Caterpillar"), ("B", "Star"), ("C", "Compressed"), ("D", "Sidebody"), ("E", "Line"), ("F", "Open"), ("G", "Bipole"),
     ("H", "Spock"), ("J", "Double Spock"), ("K", "Cpt. Kirk"), ("L", "Phalanx"), ("M", "Stairlanx"), ("N", "Stairpole"),
     ("O", "Stairpillar")],
    [("1", "Double Spock → Compressed", "270° / 270°"), ("2", "Compressed → Compressed", "360° jednej osoby"),
     ("3", "Caterpillar → Caterpillar", "zamiana miejsc"), ("4", "Open → Open", "360° / 360°"), ("5", "Star → Star", "360° / 360°"),
     ("6", "Phalanx → Phalanx", "zamiana miejsc"), ("7", "Sidebody → Sidebody", "270°"), ("8", "Star → Caterpillar", "180° / 360°"),
     ("9", "Sidebody → Sidebody", "180° / 360°"), ("10", "Caterpillar → Star", "180° / 360°"), ("11", "Open → Phalanx", "180° / 360°"),
     ("12", "Phalanx → Bipole", "270° / 180°"), ("13", "Line → Line", "180° / 180°"), ("14", "Bipole → Phalanx", "270°"),
     ("15", "Caterpillar → Sidebody", "360°"), ("16", "Compressed → Compressed", "jedna osoba przechodzi na drugą stronę"),
     ("17", "Sidebody → Sidebody", "jedna osoba przechodzi na drugą stronę"), ("18", "Spock → Stairlanx", "360° / 540°"),
     ("19", "Stairpole → Stairpole", "180° / 360°"), ("20", "Double Spock → Stairpillar", "540° / 720°"),
     ("21", "Stairlanx → Cpt. Kirk", BEZ), ("22", "Line → Compressed", "180° / 360°")],
    {**{k: START_USPA for k in "ABCD"}, "M": "Chwyt za stopę.", "N": "Chwyt za stopę.", "O": "Chwyty za stopy."},
)
FS4 = pula(
    "FS4",
    [("A", "Unipod"), ("B", "Stairstep Diamond"), ("C", "Murphy Flake"), ("D", "Yuan"), ("E", "Meeker"), ("F", "Open Accordion"),
     ("G", "Cataccord"), ("H", "Bow"), ("J", "Donut"), ("K", "Hook"), ("L", "Adder"), ("M", "Star"), ("N", "Crank"),
     ("O", "Satellite"), ("P", "Sidebody"), ("Q", "Phalanx")],
    [("1", "Molar → Molar", "360° / 360°"), ("2", "Sidebody Donut → Side Flake Donut", "360°"),
     ("3", "Side Flake Opal → Turf", "540° / 180°"), ("4", "Monopod → Monopod", "360° / 360°"), ("5", "Opal → Opal", BEZ),
     ("6", "Stardian → Stardian", "360° / 360°"), ("7", "Sidebuddies → Sidebuddies", "4 × 360°"),
     ("8", "Canadian Tee → Canadian Tee", "360° / 360°"), ("9", "Cat + Accordion → Cat + Accordion", BEZ),
     ("10", "Diamond → Bunyip", "360° / 180°"), ("11", "Photon → Photon", "360° / 360°"), ("12", "Bundy → Bundy", "540° / 360°"),
     ("13", "Mixed Accordions → Mixed Accordions", "360° / 360°"), ("14", "Bipole → Bipole", "4 × 540°"),
     ("15", "Caterpillar → Caterpillar", "4 × 360°"), ("16", "Compressed → Box", "270° / 270°"), ("17", "Danish Tee → Murphy", BEZ),
     ("18", "Zircon → Zircon", "360° / 360°"), ("19", "Ritz → Icepick", "360° / 270°"), ("20", "Zipper → Zipper", "360° / 360°"),
     ("21", "Zig Zag → Marquis", "360° / 360°"), ("22", "Tee → Chinese Tee", "270° / 360° / 270°")],
    {"1": "Starsze listy mają tu Snowflake.", "20": "Zmieniony w przepisach 2026."},
)

# -------------------------------------------------------------------- VFS
VFS2_HEAD = ["Kod", "Nazwa", "Studio", "Biblioteka", "Social", "Pozycje", "Rodzaj", "Od klasy (IBA)"]


def vfs2(sek, pozycje, randomy, bloki, klasa, wyjatki=None):
    wyjatki = wyjatki or {}
    out = []
    for rodzaj, lista in (("random", randomy), ("blok", bloki)):
        for k, n in lista:
            out.append([f"VFS2-{sek}-{k}", n, F, F, F, pozycje, rodzaj, wyjatki.get(k, klasa)])
    return out


VFS2 = (
    vfs2("BB", "belly i back",
         [("A", "Belly Star"), ("B", "Back Star"), ("C", "Belly Closed Accordion"), ("D", "Mixed Closed Accordion"),
          ("E", "Back Open Accordion"), ("F", "Mixed Open Accordion"), ("G", "Back Side Body"), ("H", "Mixed Side Body"),
          ("J", "Back Cat"), ("K", "Mixed Cat"), ("L", "Back Stair Step")],
         [("1", "Back Grip 360 Grip"), ("2", "Back Grip Over/Under Grip")], "Rookie")
    + vfs2("HU", "head up",
           [("A", "Single Grip"), ("B", "In-Facing Double Grip"), ("C", "Out-Facing Double Grip"), ("D", "Hand-to-Foot"),
            ("E", "Hands-to-Feet"), ("F", "Feet-to-Knees"), ("G", "Totem"), ("H", "Foot-to-Foot"), ("J", "Double Spock")],
           [("1", "Grip 360 Grip"), ("2", "Grip Carve Grip"), ("3", "Grip Flip Grip"), ("4", "Grip Over/Under Grip")],
           "Intermediate", {"3": "Advanced albo Open"})
    + vfs2("HD", "head down",
           [("A", "Joker"), ("B", "In-Facing Double Grip"), ("C", "Mixed In-Facing Double Grip"), ("D", "Out-Facing Double Grip"),
            ("E", "Mind Warp"), ("F", "Double Spock"), ("G", "Sole-to-Sole"), ("H", "Stair Step"),
            ("J", "Vertical Closed Accordion"), ("K", "Sixty-Nine")],
           [("1", "Sixty-Nine, zamiana HU i HD, Sixty-Nine"), ("2", "Grip 360 Grip"), ("3", "Grip Carve Grip"),
            ("4", "Grip Flip Grip"), ("5", "Grip Half-Eagle Grip"), ("6", "Grip Half-Cradle Grip")],
           "Advanced albo Open")
)
ZMIANA = "zmiana pozycji"
VFS4 = pula(
    "VFS4",
    [("A", "Cross"), ("B", "Gulley"), ("C", "Shoeshine"), ("D", "Box"), ("E", "Wave"), ("F", "Double Joker"), ("G", "Mixed Star"),
     ("H", "T-Bird"), ("J", "Flock"), ("K", "Anchor"), ("L", "Rebel"), ("M", "Chemtrails"), ("N", "Double Rebel"),
     ("O", "Trident"), ("P", "Cortex"), ("Q", "Mixed Wave")],
    [("1", "Arrowhead → Arrowhead", "360°"), ("2", "Claw → Craw", BEZ), ("3", "HD Accordion → HD Accordion", "360° / 360°"),
     ("4", "Chain Gang → Chain Gang", ZMIANA), ("5", "Mixed Accordion → Mixed Accordion", "360° / 360°"),
     ("6", "Snowflake → End of Snowflake", "180° / 180°"), ("7", "Flower → Flower", "wszyscy 360°"), ("8", "Buddy → Buddy", BEZ),
     ("9", "Shorty → Shorty", BEZ), ("10", "Mixed Anthem → Mixed Anthem", "360° / 360°"), ("11", "Fun Buddies → Fun Buddies", BEZ),
     ("12", "Pinwheel → Pinned Wheel", "180° / 180°"), ("13", "HD Star → HD Star", "wszyscy 360°"),
     ("14", "Satellite → Satellite", "360° / 360° / 360°"), ("15", "Bipole → Bipole", "wszyscy 360°"),
     ("16", "Chimmy → Chimmy", "360° i zmiana pozycji dwóch osób"), ("17", "Zins → Zins", ZMIANA), ("18", "Ding → Ding", ZMIANA),
     ("19", "Angry Pelican → Angry Pelican", "360° / 360°"), ("20", "Focus Buddies → Focus Buddies", ZMIANA),
     ("21", "Top Spot → Top Spot", BEZ), ("22", "Core Buddies → Core Buddies", BEZ)],
    {"12": "Zmieniony w przepisach 2026."},
)

# -------------------------------------------------------------- Sekwencje
SEKW_HEAD = ["Sekwencja", "Studio", "Biblioteka", "Social", "Rodzaj", "Z jakich Figur", "Uwagi"]
SEKW = [
    ["Belly → back → belly", F, F, F, "Nauka", "Barrel roll w obie strony", None],
    ["Belly → back → head up", F, F, F, "Nauka", "Belly → back, barrel roll + Back → head up", None],
    ["Head up → head down → head up", F, F, F, "Nauka", "Tranzycja przodem w obie strony", None],
    ["Back layout i tranzycja", F, F, F, "Nauka", "Back layout + Head down → head up, przodem", "Layout zacznij i skończ w head down."],
    ["Front layout i tranzycja", F, F, F, "Nauka", "Front layout + Head down → head up, przodem", "Layout zacznij i skończ w head down."],
    ["Od brzucha do head down", F, F, F, "Nauka", "Belly → back, barrel roll + Back → head up + Head up → head down, przodem", None],
    ["Runda Dynamic 2-way Intermediate", F, F, F, "Runda", "S-1, V-1, M-1", "Wystarczy pierwszych 7 Figur z karty Dynamic 2-way. Generator ułoży z nich całą rundę."],
    ["Runda Dynamic 2-way Open", F, F, F, "Runda", "S-2, V-2, M-3", None],
    ["Runda Solo Speed", F, F, F, "Runda", "S-1, V-1, M-1 dwa razy", "Wystarczy pierwszych 8 Figur z karty Dynamic Solo. Układasz ręcznie: generator nie zna Solo."],
    ["Runda Dynamic 4-way", F, F, F, "Runda", "S-1, V-1, M-1", "Te same 7 kodów co w 2-way."],
    ["Runda FS 2-way", F, F, F, "Runda", "Losowanie z karty FS 2-way", None],
    ["Runda FS 4-way", F, F, F, "Runda", "Losowanie z karty FS 4-way, 5–6 punktowanych formacji", None],
    ["Runda VFS 2-way", F, F, F, "Runda", "Losowanie z karty VFS 2-way", None],
    ["Runda VFS 4-way", F, F, F, "Runda", "Losowanie z karty VFS 4-way", None],
]

# ----------------------------------------------------------------- Social
SOCIAL_HEAD = ["Rolka", "Gotowa", "Wrzucona", "Napis na ekranie", "Co widać", "Czego potrzebuje z Labu"]
SOCIAL = [
    ["Cztery pozycje", F, F, "Belly, back, head up, head down. Od tego się zaczyna.",
     "Cztery Pozycje, po 3 sekundy każda, kamera krąży wokół postaci", "Nic, wszystko jest już w bibliotece"],
    ["Carving head down", F, F, "Lot po okręgu, głową w dół.", "Tor hd-outface-carving w całej komorze", "Opublikuj Pozycję hd-outface"],
    ["Belly na boki", F, F, "Chcesz w bok, a kręcisz się w kółko? Kolano i łokieć opadają razem.",
     "Najpierw błąd: samo kolano i postać się obraca. Potem czysty lot w bok", "Tor: belly na boki"],
    ["Belly przód i tył", F, F, "Do przodu lecisz nogami.", "Widok z boku, zbliżenie na nogi", "Tor: belly przód i tył"],
    ["Belly góra i dół", F, F, "Wiatr ten sam, a Ty lecisz w górę. Spłaszcz ciało.", "Widok z boku, łuk i płasko obok siebie",
     "Tor: belly góra i dół"],
    ["Belly obroty", F, F, "Obrót zatrzymujesz krótkim ruchem w drugą stronę.", "Widok z góry", "Tor: belly obroty"],
    ["Przed kursem AFF", F, F, "Ten ruch ćwiczysz w tunelu, zanim pierwszy raz skoczysz.",
     "Symulacja otwarcia w 3D, obok ujęcie z tunelu", "Tor: symulacja otwarcia"],
    ["Z brzucha na plecy", F, F, "Nogi, biodra, tułów. W tej kolejności.", "Barrel roll, zwolnione tempo", "Figura: belly → back, barrel roll"],
    ["Head up", F, F, "Usiądź na krześle, którego nie ma.", "Pozycja, potem lot w przód i w tył", "Tor: head up przód i tył"],
    ["Layout i tranzycja", F, F, "Layout, a zaraz po nim tranzycja.", "Cała Sekwencja z boku", "Sekwencja: back layout i tranzycja"],
    ["Od brzucha do head down", F, F, "Cztery pozycje w jednym locie.", "Cała Sekwencja, nazwa pozycji pojawia się przy każdej zmianie",
     "Sekwencja: od brzucha do head down"],
    ["Runda na zawodach", F, F, "Tak wygląda runda Dynamic 2-way.", "Dwie osoby, kamera sędziego", "Sekwencja: runda Dynamic 2-way Intermediate"],
]

# -------------------------------------------------------------- Aplikacja
APP_HEAD = ["Co dodać w Labie", "Zrobione", "Kiedy potrzebne", "Jak jest dziś"]
APP = [
    ["Sylwetki pomocnicze ukryte w bibliotece", F, "Przed pierwszym Torem ze szkicem, na przykład Belly Forward",
     "Tor opublikujesz dopiero wtedy, gdy opublikowane są wszystkie jego Pozycje. Szkice pokażą się więc w bibliotece jako osobne Pozycje."],
    ["Tory z Figur ukryte pod Pozycją", F, "Przed pierwszą opublikowaną Figurą",
     "Publikacja Figury publikuje też jej Tory. Barrel roll pokaże się dwa razy: jako Figura i jako Tor pod Belly."],
    ["Figury podzielone na pule", F, "Przed pierwszą opublikowaną pulą",
     "Wszystkie Figury trafiają do jednej listy, ułożonej po nazwie."],
    ["Generator rund dla Solo", F, "Przed rundą Solo Speed", "Generator zna tylko 2-way i 4-way."],
    ["Chwyty między osobami", F, "Przed FS i VFS", "Studio ich nie ma, nie ma też jeszcze projektu."],
    ["Pule i losowanie dla FS i VFS", F, "Przed rundami FS i VFS", "Pula zna tylko Snake, Vertical i Mixer."],
]

# ---------------------------------------------------------------- Źródła
ZRODLA_HEAD = ["Źródło", "Co z niego jest", "Link"]
ZRODLA = [
    ["FAI, Indoor FS i VFS 2026", "Karty FS 4-way i VFS 4-way. Diagramy: strony 17–25.",
     ("Otwórz PDF", "https://www.dfv.aero/downloads/2026_ISC_CR_FS_-_Indoor.pdf")],
    ["FAI, Dynamic 2-way i 4-way 2026", "Kody i nazwy. Diagramy: Annex A. Słownik pozycji i obrotów: Annex B.",
     ("Otwórz PDF", "https://www.windoor-realfly.com/wp-content/uploads/2026/08/4-way-dynamic-regulation-2026.pdf")],
    ["FAI, Solo Speed 2026", "Karta Dynamic Solo: przebieg rundy i przejścia między Mixerami.",
     ("Otwórz PDF", "https://www.dfv.aero/downloads/tgieoN-2026_ISC_CR_Dynamic_-_Solo-Speed.pdf")],
    ["AXIS, pula FS 2-way 2023", "Karta FS 2-way. FAI nie ma puli 2-way.",
     ("Otwórz PDF", "https://formations.axis.center/pdf/_DivePool_FS_2Way_(AXIS).pdf")],
    ["USPA Collegiate, FS 2-way 2026", "Prostsza pula na start. Pierwsze cztery formacje są te same co w AXIS.",
     ("Otwórz PDF", "https://formations.axis.center/pdf/_DivePool_FS_2Way_(USPA)_Collegiate.pdf")],
    ["IBA i USIS, pula VFS 2-way 2023", "Karta VFS 2-way. FAI nie ma puli 2-way.",
     ("Otwórz PDF", "https://formations.axis.center/pdf/_DivePool_VFS_2Way_(USIS)_Indoor.pdf")],
    ["IBA, lista umiejętności", "Karty Tory i Figury, poziomy.", ("Otwórz stronę", "https://www.tunnelflight.com/skills/")],
    ["dynamicflying.com, generator", "Podział na Intermediate i Open.", ("Otwórz stronę", "https://www.dynamicflying.com/generator/")],
    ["Nasze docs/pozycje.md (PR #32)", "Opisy pozycji i ruchów, linki do filmów IBA.",
     ("Otwórz PR", "https://github.com/RKJO/tunnel.lab/pull/32")],
    ["Nasz docs/katalog-figur.md", "Kody przejść i kolumna „Jak nagrać” w Dynamic. To wstępne rozpoznanie: potwierdź przy nagrywaniu.",
     ("Otwórz plik", "https://github.com/RKJO/tunnel.lab/blob/main/docs/katalog-figur.md")],
    ["Czego tu nie ma", "Z listy IBA pominąłem walking, high speed control, super positioning, half barrel roll, 3-way i safety brief. Nie należą do żadnej puli.", None],
    ["Czego nie sprawdziłem", "Filmów IBA nie otwierałem, linki są z października. Z diagramów FS i VFS są tu nazwy i obroty, bez rysunków.", None],
]

# ----------------------------------------------------------------- Start
KARTY = ["Pozycje", "Tory", "Figury", "Dynamic 2-way", "Dynamic Solo", "Dynamic 4-way", "FS 2-way", "FS 4-way", "VFS 2-way",
         "VFS 4-way", "Sekwencje"]
START = [
    ("Do Twojej decyzji", [
        ("Pula FS 2-way", "FAI jej nie ma, więc wpisałem pulę AXIS. Zapytaj Flyspot, z jakiej puli losuje na Polish Open."),
        ("Sylwetki pomocnicze", "16 szkiców, na przykład Belly Forward, to punkty Toru, a nie Pozycje. Dziś Tor wymaga ich publikacji, więc trafią do biblioteki. Proponuję je w niej ukryć."),
        ("VFS 2-way", "Nie było go na Polish Open 2026. Robimy teraz czy odkładamy?"),
        ("Rekordy prywatne", "Odhaczyłem tylko to, co widać publicznie. Jeśli masz w studiu coś więcej, odhacz to sam."),
    ]),
    ("Kolejność pracy", [
        ("1. Belly i Back", "Tory podstawowe, wejścia, wyjścia i tranzycje. Z tego robisz pierwsze rolki."),
        ("2. Head up i Head down", "Tory podstawowe, tranzycje i salta."),
        ("3. Layouty i carving", "Ostatni krok przed pulami Dynamic."),
        ("4. Dynamic 2-way", "Najpierw klasa Intermediate, 18 Figur. Pierwszą całą rundę ułożysz już z siedmiu."),
        ("5. Dynamic Solo", "Snake'i biorą Tory z 2-way. Na Polish Open 2026 to była najliczniejsza konkurencja."),
        ("6. Dynamic 4-way", "Te same kody, dochodzi druga para."),
        ("7. FS i VFS", "Na końcu, bo Lab nie ma jeszcze chwytów między osobami."),
    ]),
    ("Kiedy odhaczyć", [
        ("Studio", "Nagrane, zapisane i obejrzane z boku i z góry."),
        ("Biblioteka", "Ma okładkę, jest opublikowane i widać je na made4.pl/biblioteka."),
        ("Social", "Rolka wyszła."),
    ]),
    ("Zanim nagrasz", [
        ("Początek Toru", "Zaczynaj od pozycji neutralnej. Biblioteka pokazuje Tor pod Pozycją, od której się zaczyna."),
        ("Kod", "Wpisuj dokładnie ten z pierwszej kolumny. Po kodzie i liczbie osób generator znajduje Figurę."),
        ("Kody FS i VFS", "Mają przedrostek, na przykład FS4-A, bo obie pule zaczynają się od A i 1."),
    ]),
    ("Co jest czym", [
        ("Pozycja", "Lecisz w miejscu: Belly, Back, Head up, Head down."),
        ("Tor", "Ruch w tej samej pozycji: przód i tył, na boki, obroty, góra i dół, carving."),
        ("Figura", "Przechodzisz przez inną pozycję (tranzycja, layout) albo leci więcej osób."),
        ("Sekwencja", "Figury jedna po drugiej: layout i tranzycja albo cała runda."),
        ("Pula", "Zestaw Figur, z którego losuje się rundę."),
    ]),
]

TABS = [
    # nazwa, nagłówki, wiersze, szerokości px, kolumny z zawijaniem (0-based), kolumny z ptaszkami (0-based), ile ma być wierszy
    ("Pozycje", POZYCJE_HEAD, POZYCJE, [150, 58, 78, 56, 190, 330, 230, 110, 150, 80, 300], [0, 4, 5, 6, 10], [1, 2, 3], 10),
    ("Tory", TORY_HEAD, TORY, [80, 124, 58, 78, 56, 48, 330, 250, 190, 80, 300], [1, 6, 7, 10], [2, 3, 4], 28),
    ("Figury", FIGURY_HEAD, FIGURY, [190, 58, 78, 56, 48, 90, 215, 330, 110, 80, 280], [0, 7, 10], [1, 2, 3], 26),
    ("Dynamic 2-way", DYN_HEAD, DYN2, [72, 180, 58, 78, 56, 100, 120, 360, 260], [1, 7, 8], [2, 3, 4], 30),
    ("Dynamic Solo", DYN_HEAD, SOLO, [76, 180, 58, 78, 56, 100, 120, 360, 280], [1, 7, 8], [2, 3, 4], 38),
    ("Dynamic 4-way", DYN_HEAD, DYN4, [72, 180, 58, 78, 56, 100, 120, 360, 260], [1, 7, 8], [2, 3, 4], 30),
    ("FS 2-way", FS_HEAD, FS2, [68, 180, 58, 78, 56, 80, 285, 315], [1], [2, 3, 4], 36),
    ("FS 4-way", FS_HEAD, FS4, [68, 180, 58, 78, 56, 80, 185, 260], [1], [2, 3, 4], 38),
    ("VFS 2-way", VFS2_HEAD, VFS2, [92, 170, 58, 78, 56, 100, 80, 150], [1], [2, 3, 4], 42),
    ("VFS 4-way", FS_HEAD, VFS4, [76, 180, 58, 78, 56, 80, 240, 220], [1], [2, 3, 4], 38),
    ("Sekwencje", SEKW_HEAD, SEKW, [190, 58, 78, 56, 80, 340, 300], [0, 5, 6], [1, 2, 3], 14),
    ("Social", SOCIAL_HEAD, SOCIAL, [150, 66, 78, 280, 300, 270], [0, 3, 4, 5], [1, 2], 12),
    ("Aplikacja", APP_HEAD, APP, [200, 76, 230, 360], [0, 2, 3], [1], 6),
    ("Źródła", ZRODLA_HEAD, ZRODLA, [180, 300, 110], [0, 1], [], 12),
]
