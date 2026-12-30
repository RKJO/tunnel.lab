# Pozycja, Tor, Figura, Sekwencja

Jak dzielimy latanie na kawałki, żeby biblioteka Laba miała jeden porządek. Podział jest nasz, nie z przepisów. Przyjęty 30.12.2026,
a miejsce Snake'a sprawdzamy jeszcze na próbie. Pełna lista rzeczy z numerami: [Spis biblioteki](spis-biblioteki.md).

## Cztery poziomy

| Poziom | Co to jest | Przykłady |
| --- | --- | --- |
| **Pozycja** | jak ułożone jest ciało w miejscu | belly, back, head up, head down; odmiany: mantis, knee fly, daffy, shelf |
| **Tor** | jeden ruch w jednej Pozycji, bez zmiany strony (inface albo outface) | przód i tył, na boki, obroty, góra i dół, carving inface |
| **Figura** | jeden manewr z nazwą, początkiem i końcem; Pozycja i strona mogą się w nim zmieniać | tranzycja, salto, layout, wejście, wyjście, konektor, Snake, Vertical, Mixer, formacja FS |
| **Sekwencja** | Figury jedna po drugiej | belly → back → head up, runda Dynamic, losowanie FS |

Pozycja i jej Tory to razem **elementy**: z nich zbudowana jest każda Figura.

## Jak zdecydować

1. **Czy ciało zostaje w jednej Pozycji i po jednej stronie?** Tak: to Tor. Nie: Figura albo Sekwencja.
2. **Czy da się wymienić kawałek, a całość dalej ma sens?** Tak: to Sekwencja. Z rundy wyjmiesz S-1 i wstawisz S-3. Nie: to Figura.
   S-2 bez środkowego carve'a nie jest już S-2.

Figura też jest zapisana jako Tor albo kilka Torów, po jednym na osobę. W Labie Tor to po prostu zapisany lot, a w bibliotece pokazujemy
osobno tylko te Tory, które są jednym ruchem.

## Przypadki graniczne

| Co | Gdzie | Dlaczego |
| --- | --- | --- |
| Carving cały czas inface | Tor | jeden ruch, jak przód i tył |
| Carving z inface na outface (carve switch) | Figura | zmienia się strona |
| Flare, carve switch | na razie w Torach | w planie stoją przy swojej Pozycji; do przeniesienia, gdy opiszemy technikę |
| Snake | Figura, na próbę | patrz niżej |
| Vertical, Mixer | Figura | jeden kod w przepisach i jeden element rundy |
| Blok FS i VFS | Figura | formacja, obrót i formacja liczą się razem, choć w środku są dwie formacje |
| Wejście i wyjście | Figura | mają początek i koniec w drzwiach |
| Konektor | Figura | wstawia się go między inne Figury; możemy układać własne, których nie ma w przepisach |
| Snake 2-way i 4-way | Figura | ten sam Tor, kolejne osoby lecą po nim z opóźnieniem |

## Snake: sprawdzamy

Instruktor widzi Snake'a jako Sekwencję trzech carve'ów, a Sekwencja mogłaby zawierać inne Sekwencje. Za Figurą przemawia to, że szerokość
linii i zatwierdzanie działają tylko na całym locie. W bibliotece stoi więc „Próba: S-2 z trzech carve'ów”: ten sam Snake złożony
z trzech Figur. Dwa pytania rozstrzygają:

1. Czy ćwiczyłbyś i nazwał każdą część osobno?
2. Czy środkową część wstawisz bez przeróbek do innego lotu?

Dwa razy „tak” znaczy, że Snake jest Sekwencją i warto dodać w Labie Sekwencje w Sekwencjach.

## Źródła

- [FAI Dynamic 2-way i 4-way 2026](https://www.windoor-realfly.com/wp-content/uploads/2026/08/4-way-dynamic-regulation-2026.pdf): kody
  i budowa Snake'a, Verticala i Mixera. Szczegóły: [Dynamic Speed](dynamic.md).
- Podział na poziomy i miejsce Snake'a: ustalenia z instruktorem, 30.12.2026.
