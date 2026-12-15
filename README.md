# Darts – Zähler & Statistik

Eine Web-App (PWA) fürs iPhone, die beim Darts die Punkte zählt und Statistiken sammelt.
Sie läuft komplett offline, und alle Daten bleiben auf deinem Gerät.

## Installation auf dem iPhone
1. Öffne die App-Adresse (GitHub Pages) in **Safari**.
2. Tippe auf **Teilen** und dann auf **„Zum Home-Bildschirm“**.
3. Starte die App künftig über das Icon auf dem Homescreen.

## Funktionen (Phase 1)
- **X01**: 101, 301, 501, 701 oder eigene Startpunktzahl
- **Single/Double/Master In** und **Double/Single/Master Out**
- **Legs und Sets** („First to“), Anwurf wechselt automatisch
- **1–8 Spieler** mit gespeicherten Profilen, Reihenfolge frei wählbar oder ausgelost
- **Dart-für-Dart-Eingabe** mit Double/Triple-Taste, 25, Bull und Daneben
- **Bust-Erkennung** (Überwerfen, Rest 1, Finish ohne Doppel)
- **Rückgängig**, auch über Aufnahmen und Legs hinweg und nach Spielende
- **Checkout-Vorschläge** ab 170, passend zu den restlichen Darts der Aufnahme
- **Live-Werte**: Rest, 3-Dart-Ø, Darts im Leg, letzte Aufnahme
- **Statistik pro Spiel**: 3-Dart-Ø, First-9-Ø, Checkout-Quote, höchstes Finish,
  bestes Leg, 180/140+/100+
- **Leg-Verlauf** Aufnahme für Aufnahme
- **Spielerprofile** mit Gesamtstatistik und Siegquote
- **Revanche** mit einem Tipp (Anwurf wechselt)
- Laufendes Spiel übersteht das Schließen der App, Bildschirm bleibt während des Spiels an
- Dark Mode, **Backup** als JSON-Datei

## Geplant
- **Phase 2 – Turniere**: K.-o.-System, Gruppenphase mit anschließendem K.-o., Liga
  (jeder gegen jeden, Hin- und Rückrunde), Tabellen und Turnierbaum
- **Phase 3 – Statistik**: Verlaufsdiagramme, Doppel-Statistik, Rekorde, Kopf-an-Kopf-Bilanz
- **Phase 4 – Training**: Cricket, Around the Clock, Bob's 27, 121, Computergegner, Caller-Ansagen

## Technik
Reines HTML, CSS und JavaScript (ES-Module) ohne Build-Schritt. Die Daten liegen in IndexedDB,
ein Service Worker sorgt für den Offline-Betrieb. Ein Spiel speichert nur die geworfenen Darts;
Spielstand und Statistik werden daraus berechnet (`js/x01.js`).

Nach einer Änderung an den Dateien die `VERSION` in `sw.js` erhöhen.
