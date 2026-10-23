# Sekcja „Kiedy lecimy?” – specyfikacja (tunnel.lab)

> Research właściciela, wklejony 15.10.2026 (sesja etapu 6). Opisuje sekcję zgłoszeń lotów na stronie:
> wolne terminy pobieramy z API Flyspot (tylko odczyt), a klient wysyła do Rafała
> **zgłoszenie chęci lotu** (WhatsApp lub e-mail). To NIE jest rezerwacja ani płatność.
> Uwaga z etapu 6: stack opisany w pkt 1 (React) dotyczy playera/backendu na `app.made4.pl`; strona publiczna
> to statyczny `site/index.html`, sekcja może być wyspą JS wołającą backend. Decyzje: `strona-www.md`.

## 1. Cel i zakres

- Pokazać klientowi wolne dni i godziny w tunelu Flyspot Warszawa.
- Pozwolić mu wybrać slot i wysłać zgłoszenie do Rafała (instruktora).
- Rafał sam potwierdza termin i rezerwuje go w systemie Flyspot.
- **Poza zakresem:** koszyk, płatności, logowanie, zapisywanie czegokolwiek w Flyspot.

Stack: backend w Pythonie, frontend w React, baza PostgreSQL, hosting na MyDevil.

## 2. Przepływ dla klienta

1. Klient wybiera dzień w kalendarzu (dni z API `calendars/days`).
2. Widzi wolne godziny w tym dniu (API `calendars/days/slots`, tylko `isAvailable: true`).
3. Klika slot i wypełnia krótki formularz.
4. Wysyła zgłoszenie jednym z dwóch przycisków:
   - **WhatsApp:** link `wa.me` z gotową treścią wiadomości.
   - **E-mail:** formularz trafia do backendu, który zapisuje zgłoszenie w bazie i wysyła maila do Rafała.
5. Widzi komunikat: „Dzięki! Potwierdzę dostępność i odezwę się w ciągu X godzin.”

## 3. API Flyspot (nieoficjalne, tylko odczyt)

Base URL: `https://be.flyspot.com/api`

### Nagłówki

| Nagłówek | Wartość | Wymagany |
|---|---|---|
| `content-type` | `application/json` | tak |
| `accept` | `application/json` | zalecany |
| `x-format` | `Flyspot` | **tak** (bez niego HTTP 400) |
| `sessionid` | dowolny UUID | nie (działa bez niego) |

### Identyfikatory (konfiguracja)

Trzymać w konfiguracji lub zmiennych środowiskowych, a nie w kodzie. Wartości testowe to oferta „Loty dla osoby dorosłej”, wariant „2 loty”, Warszawa:

```env
FLYSPOT_OFFER_ID=848e2973-ebea-4a26-8631-07cb5feae093
FLYSPOT_OFFER_VARIANT_ID=731b090f-5494-4a1f-90d5-1facfa6ad547
FLYSPOT_PRODUCT_ID=172544f8-b36e-48ca-b558-0fc3ebaba227
FLYSPOT_LOCATION_ID=a9f79c8e-29ee-429d-92fb-76ac86e31208   # Warszawa
```

> ⚠️ Do decyzji: z której oferty Flyspot brać sloty. Docelowo może to być oferta
> coachingowa lub pakiet minutowy (zakładki „Chcę więcej” / „PRO”), a dostępność może się
> różnić. Każda oferta i wariant ma własne ID. Odczytuje się je z ruchu sieciowego na
> stronie `cs.flyspot.com/flyspot/offer/<offerId>` (DevTools → Network).

### 3.1 Dni: `POST /calendars/days`

Request:

```json
{
  "offerId": "848e2973-ebea-4a26-8631-07cb5feae093",
  "offerVariantId": "731b090f-5494-4a1f-90d5-1facfa6ad547",
  "locationId": "a9f79c8e-29ee-429d-92fb-76ac86e31208",
  "startDate": "2026-10-19",
  "endDate": "2026-10-25",
  "basketItemId": null,
  "offerVariantProducts": [
    { "id": "172544f8-b36e-48ca-b558-0fc3ebaba227", "quantity": 1 }
  ]
}
```

Response (skrócony):

```json
{
  "minutesAmount": 2.0,
  "isMinimalMinutesAmount": false,
  "days": [
    {
      "date": "2026-10-19",
      "status": "Available",
      "originalPrice": 299.0,
      "actualPrice": 299.0,
      "isMinimalPrice": false,
      "productPromotionIds": []
    }
  ]
}
```

Dni wcześniejsze niż dzisiaj mają status inny niż `Available` (na stronie Flyspot wyświetlają się jako „Niedostępne”).

### 3.2 Godziny w dniu: `POST /calendars/days/slots`

Request: ten sam payload, ale zamiast `startDate`/`endDate` jest pojedyncza data:

```json
{
  "offerId": "...",
  "offerVariantId": "...",
  "locationId": "...",
  "date": "2026-10-23",
  "basketItemId": null,
  "offerVariantProducts": [{ "id": "...", "quantity": 1 }]
}
```

Response to tablica 48 półgodzinnych slotów (00:00–24:00):

```json
[
  {
    "isAvailable": true,
    "date": "2026-10-23",
    "from": "08:00:00",
    "to": "08:30:00",
    "originalPrice": 299,
    "actualPrice": 299,
    "availableMinutes": 30,
    "availableEntries": null,
    "isNightHours": true,
    "restrictedDivingKind": null,
    "eventKind": "None",
    "productPromotionIds": []
  }
]
```

Znaczenie pól:

- `isAvailable`: czy slot można wybrać. Pokazujemy tylko te z `true`.
- `availableMinutes`: ile minut lotu zostało wolnych w slocie (0–30). Jeśli mniej niż ok. 10, oznaczamy slot jako „ostatnie miejsca”.
- `eventKind`: zwykle `None`. Inna wartość oznacza wydarzenie specjalne (np. Halloween). Można to pokazać jako badge.
- `restrictedDivingKind`: jeśli nie `null`, slot ma ograniczenie (np. tylko określony rodzaj latania).

Wynik zweryfikowany: dla 23.10.2026 API zwróciło 18 dostępnych slotów, tyle samo, ile pokazuje strona Flyspot.

## 4. Backend (Python)

Wszystkie zapytania do Flyspot idą **z backendu**, nie z przeglądarki. Powody: CORS, cache i mniejsze obciążenie Flyspot.

### `GET /api/availability/days?from=YYYY-MM-DD&to=YYYY-MM-DD`

- Woła `calendars/days`, zakres maksymalnie ok. 31 dni.
- Zwraca uproszczoną listę: `[{ "date": "2026-10-23", "available": true }]`.

### `GET /api/availability/slots?date=YYYY-MM-DD`

- Woła `calendars/days/slots`.
- Zwraca tylko dostępne sloty, uproszczone:
  `[{ "from": "08:00", "to": "08:30", "freeMinutes": 30, "almostFull": false, "event": null }]`.
- Ceny Flyspot domyślnie ukryte. Do decyzji, czy je pokazywać.

### `POST /api/inquiries`

Body:

```json
{
  "date": "2026-10-23",
  "slotFrom": "17:30",
  "name": "Jan",
  "phone": "+48...",
  "email": "jan@example.com",
  "people": 2,
  "level": "first_time | returning | coaching",
  "message": "..."
}
```

- Walidacja: wymagane `date`, `slotFrom`, `name` oraz co najmniej jedno z `phone` / `email`.
- Zapis w PostgreSQL (tabela `inquiries`) ze statusem `new`. Późniejsze statusy: `confirmed`, `rejected`, `contacted`.
- Wysyłka maila do Rafała przez SMTP na MyDevil. Opcjonalnie potwierdzenie do klienta.
- Ochrona przed spamem: honeypot i rate limit per IP. Opcjonalnie Cloudflare Turnstile.

### Cache i odporność

- Cache odpowiedzi Flyspot: 3–5 minut (klucz to endpoint + data/zakres + ID oferty).
- Timeout zapytania do Flyspot: ok. 5 s.
- Jeśli Flyspot zwróci błąd lub zmieni format, frontend chowa kalendarz i pokazuje sam formularz z polem „preferowany termin”. Strona ma działać zawsze.
- Logować błędy integracji, bo API jest nieoficjalne i może się zmienić bez uprzedzenia.

## 5. Frontend (React)

- Pasek tygodnia lub kalendarz miesiąca. Niedostępne dni są wyszarzone.
- Po wyborze dnia pokazujemy siatkę wolnych godzin z badge „ostatnie miejsca” lub nazwą wydarzenia.
- Po wyborze slotu otwiera się formularz (panel boczny albo modal na mobile).
- Dwa przyciski wysyłki:
  - **„Wyślij na WhatsApp”** otwiera
    `https://wa.me/48XXXXXXXXX?text=<encodeURIComponent(treść)>`.
    Przykładowa treść: `Cześć Rafał! Chcę polatać 23.10 (pt) o 17:30. Osoby: 2, poziom: pierwszy raz. Jan, +48...`
    Opcjonalnie można równolegle zapisać zgłoszenie przez `POST /api/inquiries` z kanałem `whatsapp`.
  - **„Wyślij mailem”** wysyła `POST /api/inquiries`.
- Strefa czasowa: Europe/Warsaw. Daty wyświetlamy po polsku, np. „pt, 23 paź”.

## 6. Teksty (UX copy)

- Nagłówek: **„Kiedy lecimy?”** albo „Sprawdź wolne terminy”.
- Przycisk: **„Zgłoś chęć lotu”** albo „Zapytaj o ten termin”.
- Dopisek pod formularzem: *„To nie jest rezerwacja. Sprawdzę dostępność w tunelu i odezwę się w ciągu X godzin, żeby potwierdzić termin.”*
- Dopisek przy kalendarzu: *„Wolne terminy na podstawie danych Flyspot Warszawa, mogą się zmienić.”*

## 7. Otwarte decyzje

- [ ] Która oferta / wariant Flyspot jest źródłem slotów (ID w sekcji 3).
- [ ] Czy pokazywać ceny Flyspot, własne ceny, czy żadne.
- [ ] Numer WhatsApp i adres e-mail docelowy.
- [ ] Czas odpowiedzi „w ciągu X godzin”.
- [ ] Czy klient dostaje maila z potwierdzeniem przyjęcia zgłoszenia.
- [ ] Czy dodać panel admina do przeglądania zgłoszeń (lista z tabeli `inquiries`).
