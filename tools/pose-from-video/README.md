# Pozycja z filmu

Z filmu lotu w komorze i etykiety „czas → pozycja” powstaje **szkic** Pozycji i Toru do poprawienia w studiu.
Nic nie publikuje się samo. Plan: `docs/superpowers/plans/2026-10-31-analiza-wideo.md`, research i wybór narzędzi:
`docs/research-pozycje-z-wideo.md`, lista filmów: `docs/materialy-wideo-pozycje.md`.

**Prawa do filmów.** Filmy IBA, RealFly i innych zostają na tym komputerze: `work/` jest w `.gitignore`, do repo
nie trafiają ani filmy, ani klatki z nich. Studio czyta film z pliku lokalnego i niczego nie wysyła na serwer.

## Instalacja

Python 3.12, CPU wystarczy (bez GPU). Licencje: rtmlib Apache-2.0, onnxruntime MIT, OpenCV Apache-2.0,
yt-dlp Unlicense; bez SMPL i bez Ultralytics (AGPL).

    cd tools/pose-from-video
    python3 -m venv venv
    venv/bin/pip install -r requirements.txt

Modele (YOLOX-m i RTMPose-m, ok. 150 MB) rtmlib pobiera przy pierwszym uruchomieniu do `~/.cache/rtmlib`.
ffmpeg nie jest potrzebny.

## Potok

    venv/bin/python fetch.py W_gkJxJ_eFM                     # → work/W_gkJxJ_eFM.mp4 (≤1080p, bez dźwięku)
    venv/bin/python detect.py work/W_gkJxJ_eFM.mp4 --step 5 \
        --chamber x0,y0,x1,y1 --sheet work/W_gkJxJ_eFM.jpg   # → work/W_gkJxJ_eFM.keypoints.json
    node draft.mjs work/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
        --segments 7-17:back-neutral,18-29:back-up,30-38:back-down   # → .poses.json, .clips.json, .fits.json
    venv/bin/python report.py work/W_gkJxJ_eFM.mp4 work/W_gkJxJ_eFM.fits.json --out work/fit.jpg
    cd ../../server && .venv/bin/python manage.py import_poses ../tools/pose-from-video/work/W_gkJxJ_eFM.poses.json \
        --author rafal --draft                              # i import_clips … .clips.json --draft

`--chamber` to prostokąt komory w pikselach, odczytany raz z pierwszej klatki; liczą się tylko osoby z biodrami
w środku (odbicie w szybie, instruktor za szybą i widzowie odpadają). Bez niego cała klatka. `--sheet` zapisuje
arkusz 8 klatek ze szkieletem do obejrzenia.

`--poses` to lista rekordów Pozycji (`npm run dump` albo katalog z bazy), etykiety odcinków to ich slugi.
Etykiety „czas → Pozycja” daje właściciel; dla RealFly wzięte z plansz w filmie.

`yt-dlp` ostrzega o braku środowiska JS dla YouTube. Nie włączamy go, bo wymaga pobierania kodu solvera z GitHuba
w trakcie działania; format 1080p MP4 schodzi bez niego.

## Testy

    venv/bin/python -m unittest test_detect.py
    node --test fit.test.mjs

## Wyniki próbne (CPU, 2026-10-31)

| film | klatki | pewność ≥ 0,5 | czas |
|---|---|---|---|
| RealFly „Back fly up/down” (W_gkJxJ_eFM), 5–40 s | 176 | 96 % | 1,4 s/klatkę (4 obroty) |
| to samo, 4–45 s | 206 | 89 % | spadek po 40 s to plansza „TRAIN” i ujęcie od dołu |
| hero-zawody (montaż 720×1280, cała klatka), tylko obraz prosty | 69 | 51 % | |
| to samo, 4 obroty | 69 | 59 % | 5–10 s (głową w dół): 43 % → 67 %; 8,0 s: 0,39 → 0,62 przy obrocie 180° |

Obroty pomagają głównie przy pozycjach głową w dół i na boku. Bez `--chamber` wygrywa największa osoba w kadrze,
więc w montażu z widownią i ujęciami przy drzwiach prostokąt komory jest konieczny.

## Pętla zamknięta i bramka pewności

    ORIGIN=http://localhost:5185 AVATAR=tunnel-red node loop-check.mjs --out work/loop-red   # render → detect → fit
    node loop-check.mjs --out work/loop-red --reuse                                         # tylko ponowne dopasowanie

Wynik z 31.10 i decyzja D2 są w `docs/research-pozycje-z-wideo.md`, sekcja 3.6. Mediana błędu kąta wynosi 9–10°.
Nogi są wiarygodne, ręce z jednego ujęcia przekraczają 30° w co szóstym przypadku. `draft.mjs` przyjmuje tylko
stawy o medianie pewności co najmniej 0,5. Pozostałe zostają z katalogu i są wypisane w `meta.unseen`.
