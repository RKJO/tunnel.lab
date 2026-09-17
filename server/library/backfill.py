"""
Jednorazowe doprowadzenie zapisanych torów do nowego znaczenia `poseId`.

Do tej pory `poseId` opisywał JEDEN waypoint, a jego brak znaczył „weź pozycję
z panelu". Teraz `poseId` znaczy „od tego waypointu w przód", a brak — „to samo, co
wcześniej". Ta sama treść w bazie znaczyłaby więc co innego: waypointy, które
autor zostawił puste jako fazę neutralną, zaczęłyby ciągnąć poprzednią pozycję
przez cały przelot.

Dlatego puste `poseId` stają się JAWNE, zanim ktokolwiek zobaczy różnicę.
"""

# ponytail: slugi neutralnych zaszyte jako "<kategoria>-neutral" — taka jest
# konwencja w src/poses/index.js i nic jej nie egzekwuje. Migracja jest
# jednorazowa, więc późniejsza zmiana sluga neutralnej już jej nie dotyczy.
NEUTRAL = {
    "belly": "belly-neutral",
    "back": "back-neutral",
    "sit": "sit-neutral",
    "head-down": "head-down-neutral",
}


def fill_inherited_poses(waypoints, category_of):
    """
    Puste `poseId` zastępuje neutralną kategorii najbliższego ułożonego waypointu.

    Najbliższa znaczy: najpierw wstecz, bo to waypointy PO ułożonym zmieniają
    znaczenie; dopiero gdy nic nie ma z tyłu (luka na początku toru) — w przód.

    Tor bez ANI JEDNEGO ułożonego waypointu zostaje nietknięty: nie ma z czego
    wyprowadzić kategorii, a zgadywanie byłoby cichą decyzją o cudzej pracy.

    `category_of` to mapa slug -> kategoria pozycji. Pozycja, której nie ma
    w mapie (skasowana, osierocone odniesienie), nie służy za źródło kategorii.
    """
    posed = [i for i, k in enumerate(waypoints) if k.get("poseId") in category_of]
    if not posed:
        return waypoints

    out = []
    for i, waypoint in enumerate(waypoints):
        if waypoint.get("poseId"):
            out.append(waypoint)
            continue
        earlier = [p for p in posed if p < i]
        source = earlier[-1] if earlier else posed[0]
        neutral = NEUTRAL.get(category_of[waypoints[source]["poseId"]])
        out.append({**waypoint, "poseId": neutral} if neutral else waypoint)
    return out
