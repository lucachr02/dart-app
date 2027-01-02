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
- Dark Mode, **Backup** als JSON-Datei, auch zum Zusammenführen zweier Geräte

## Funktionen (Phase 2: Turniere)
- **Drei Modi**: Liga (jeder gegen jeden oder feste Anzahl Spiele pro Spieler), K.-o.-System, Gruppenphase mit anschließendem K.-o.
- **Liga vorzeitig beenden** und mit den Besten der Tabelle direkt in die K.-o.-Phase wechseln
- **Reihenfolge** der offenen Spiele frei änderbar
- **Liga/Gruppen**: Anzahl Gruppen, wie viele pro Gruppe weiterkommen, 1–4 Durchgänge
  (Hin- und Rückrunde), Punkte für Sieg und Niederlage, optional Playoffs nach der Liga
- **Tiebreaker** frei wähl- und sortierbar: Leg-Differenz, direkter Vergleich, gewonnene Legs, Average
- **K.-o.**: Spiel um Platz 3, **Doppel-K.-o.** mit Verliererrunde und optionalem Entscheidungsspiel
  im Finale, automatische Freilose bei ungerader Teilnehmerzahl
- **Setzliste**: ausgelost, nach eigener Reihenfolge oder nach Average (Gruppen in Schlangenlinie);
  nach der Gruppenphase Paarungen über Kreuz (A1–B2) oder ausgelost
- **Spielformat pro Phase und pro Runde**: z. B. Gruppen „First to 2“, Halbfinale „First to 3“, Finale in Sets
- **Anwurf**: Erstgenannter oder zufällig
- Spielplan mit „Als Nächstes“, Tabellen, Turnierbaum, Turnierstatistik und Siegerpodest
- Turnierspiele werden direkt im Zähler gespielt; alternativ **Ergebnis von Hand eintragen**

## Funktionen (Phase 3: Statistik)
- **Verlaufsdiagramm** pro Spieler: 3-Dart-Ø, First 9 oder Checkout-Quote, pro Spiel, Woche oder Monat
- **Filter nach Startpunktzahl** (z. B. nur 501)
- **Doppel-Statistik**: Trefferquote und Versuche für jedes Doppel
- **Rekorde** mit Datum und Link zum Spiel, Meldung bei neuen Rekorden im Spiel und auf der Ergebnisseite
- **Bestenliste** aller Spieler
- **Kopf-an-Kopf-Bilanz** gegen jeden Gegner (Spiele zu zweit)

## Funktionen (Phase 4: Cricket und Training)
- **Cricket**: Standard, Cut-Throat oder ohne Punkte, mit MPR (Marks pro Runde) und eigener Statistik
- **Computergegner** für X01 und Cricket, Stärke von Ø 20 bis Ø 100
- **Training**: Around the Clock (jedes Feld, Double oder Triple), Bob's 27, 121 Checkout,
  mit Bestleistungen und Verlauf pro Spieler
- **Caller-Ansagen** auf Englisch mit fünf Stimmen (unter „Mehr“). Die Aufnahmen in `audio/` sind
  computererzeugt ([Kokoro](https://github.com/hexgrad/kokoro), Apache 2.0) mit `tools/caller-voices.py`

## iPad und persönliche Checkout-Wege
- **iPad-Ansicht** ab 740 px Breite: im Querformat Punktestände links, Eingabe rechts; das iPhone behält seine Ansicht
- **Checkout-Wege nach Spieler**: Hauptzahl (20, 19, 18, 17) und starke Doppel werden aus den letzten Spielen gelernt
- Wer das Leg beginnt, steht auf der Anzeige an erster Stelle

## Technik
Reines HTML, CSS und JavaScript (ES-Module) ohne Build-Schritt. Die Daten liegen in IndexedDB,
ein Service Worker sorgt für den Offline-Betrieb. Ein Spiel speichert nur die geworfenen Darts;
Spielstand und Statistik werden daraus berechnet (`js/x01.js`).

Nach einer Änderung an den Dateien die `VERSION` in `sw.js` erhöhen.
