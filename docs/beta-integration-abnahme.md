# Greenhand – Übertragung hinter persönlicher Profil-Beta

Die 154 Quelländerungspfade aus Haushaltsmanager Copy wurden vollständig mit Basis und Ziel verglichen und konfliktbewusst integriert. Neuere Bilanz-, Beleg-, Ausgleichs-, Aufgabenrechte-, Vorschlags-, Variablen- und Einkaufsdetailfunktionen bleiben erhalten.

## Was neu ist

Profi-Lager mit Lagerorten, Beständen, Bewegungen, Barcodes und Scanner, Inventur, Chargen/Ablaufdaten, Planung, Lieferantenpreisen, Etiketten und Export. Garten mit Beeten, Pflanzenenzyklopädie, Mischkultur-/Erntehinweisen und Beetplan einschließlich Einzelpflanze, Kräuterfläche und Feldabschnitt. Außerdem strukturierte Verlaufs-/Benachrichtigungsverbesserungen, Mitgliederstatistik und sichere eigene Fotosynchronisierung.

## So wird es freigeschaltet

Im persönlichen Profil **Beta-Einstellungen** einschalten. Standard ist **AUS**. Jede Person entscheidet für sich; andere Mitglieder und Adminrollen werden nicht automatisch freigeschaltet. Neue Oberflächen und Serverzugriffe bleiben bei AUS oder unbestätigter Einstellung gesperrt. Ausschalten stoppt die Nutzung, löscht aber keine gespeicherten Garten-/Lagerdaten. Normales Inventar, Einkauf und Bilanz bleiben verfügbar.

## Prüfung und Sicherung

- 2020 datenbankfreie Tests in 115 Dateien erfolgreich; TypeScript ohne Fehler, alle sieben Sprachen geprüft, Produktionsbuild erfolgreich.
- 71/71 echte lokale Browserprüfungen auf Handygröße und Desktop erfolgreich; Betawechsel, zwei Personen, Profilwechsel, Datenerhalt, normale Bilanz/Inventar und Beetplanbedienung geprüft. Keine echten API-Aufrufe oder Testdatensätze.
- Native Barcode-Druckfenster einschließlich Sprache/RTL und aktiver Schließung sowie virtuelle Kamera mit tatsächlich beendeten Kamerastreams geprüft; acht laufende Lagertransporte bei AUS abgebrochen. Die mobile Inventar-Aktionsleiste ist ohne horizontalen Überlauf nutzbar.
- Neue additive Zielmigration 0066 vollständig angewendet: 18 Tabellen, 59 Fremdschlüssel, persönliche Beta standardmäßig AUS. 1308 reale Strukturprüfungen bestätigen auch den unveränderten Altbestand an Spalten/Indizes/Verknüpfungen.
- Gefundener echter Garten-Aktualisierungsfehler und fünf konkrete Lager-Abbruch-/Druck-/Scanner-/Cache-/Rollenprobleme an der Ursache behoben und zusätzlich getestet.
- Temporäre Testansichten entfernt, ursprünglicher App-Einstieg unverändert. Zielcheckpoint gehört zu dieser Abnahme; **keine produktive Veröffentlichung**.

## Grenzen

Die Browserprüfung nutzt ausschließlich lokale fiktive Daten. Serverrechte und Transaktionen wurden mit isolierten Router-/Datenbank-Mocks geprüft, nicht mit Schreibtests auf echten Haushaltsdaten. Echte Geräte-Kamera und physischer Drucker sind nicht Teil dieser Prüfung. Die neuen Scannerpakete benötigen Node ≥24; geprüft und dokumentiert ist 24.23.0. Der Build enthält einen nicht blockierenden Hinweis auf große JavaScript-Bündel.

Die vollständige technische Umsetzung einschließlich aller 154 Dateientscheidungen steht in `docs/beta-integration-plan.md` im Projekt.
