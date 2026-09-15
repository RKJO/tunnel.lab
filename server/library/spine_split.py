"""
Podział jednego kąta kręgosłupa na trzy niezależne kręgi, proporcjonalnie
do dawnej wagi (0.4/0.35/0.25 — patrz src/poses/joints.js). Wyciągnięte
z migracji 0004 do osobnego modułu, tak jak `fill_inherited_poses` w
`backfill.py` — migracja jest efektem ubocznym (zapis do bazy), ta funkcja
nim nie jest, więc da się przetestować bez bazy danych.
"""

LOWER_WEIGHT = 0.4
MID_WEIGHT = 0.35


def split_arch(value):
    """Dzieli jeden kąt na (lower, mid, upper) zachowując dokładną sumę.

    Reszta zaokrąglenia świadomie ląduje w `upper` (najmniej wizualnie
    dominujący odcinek) — stąd `upper` liczone jako odjęcie, nie osobne
    zaokrąglenie, żeby suma trzech wyników ZAWSZE równała się `value`.
    """
    lower = round(value * LOWER_WEIGHT)
    mid = round(value * MID_WEIGHT)
    upper = value - lower - mid
    return lower, mid, upper
