# Crowtail A6 GSM/GPRS – micro:bit V2

![Crowtail A6 GSM/GPRS](crowtail_a6.jpg)

Biblioteka MakeCode do obsługi modułu Crowtail A6 GSM/GPRS
za pomocą BBC micro:bit V2.

## Funkcje

- Inicjalizacja modemu UART.
- Sprawdzanie gotowości karty SIM.
- Sprawdzanie połączenia z siecią GSM.
- Odczyt siły sygnału i nazwy operatora.
- Wykonywanie i odbieranie połączeń telefonicznych.
- Identyfikacja numeru dzwoniącego.
- Pomiar czasu aktualnej i ostatniej rozmowy.
- Regulacja głośności słuchawek – 3 poziomy.
- Niezależne wyciszanie mikrofonu i słuchawek.
- Wysyłanie i odbieranie SMS.
- Odczyt numeru nadawcy, daty i godziny SMS.
- Usuwanie SMS.
- Wysyłanie tonów DTMF do rozmówcy.
- Obsługa zdarzeń w tle.
- Bloki w języku polskim i angielskim.

## Podłączenie

| BBC micro:bit V2 | Crowtail A6 |
|---|---|
| P14 (TX) | RX |
| P13 (RX) | TX |
| GND | GND |

Parametry UART: 115200 baud, 8N1.

Moduł wymaga oddzielnego zasilania.
Bibliotekę testowano z zasilaczem 5 V / 3 A.

Nie należy zasilać modemu bezpośrednio z micro:bit.

## Zdarzenia

- Gdy telefon dzwoni.
- Gdy rozpoczęto rozmowę.
- Gdy zakończono rozmowę.
- Gdy odebrano SMS.
- Gdy wysłano SMS.
- Gdy wystąpił błąd wysyłania SMS.

## Instalacja

W Microsoft MakeCode wybierz Rozszerzenia i wyszukaj:

https://github.com/pawelkasprowicz/pxt-crowtail-a6-gsm-gprs

## Przykład

Przycisk A odbiera rozmowę.
Przycisk B kończy rozmowę.

```typescript
crowtail_a6.init(SerialPin.P14, SerialPin.P13)

crowtail_a6.onIncomingCall(function () {
    basic.showString("RING")
})

input.onButtonPressed(Button.A, function () {
    crowtail_a6.answer()
})

input.onButtonPressed(Button.B, function () {
    crowtail_a6.hangUp()
})
```

## Wymagania i ograniczenia

- BBC micro:bit V2.
- Crowtail A6 GSM/GPRS.
- Aktywna karta SIM.
- Dostęp do sieci GSM 2G.
- Obsługa SMS testowana bez polskich znaków.
- Brak dekodowania przychodzących tonów DTMF.
- Transmisja danych GPRS nie jest obsługiwana.

## Wersja

0.1.4

## Autor

Paweł Kasprowicz