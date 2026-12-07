# Einkaufsliste: Mengen beim Erstellen erkennen

## Verhalten

Die Erkennung betrifft ausschließlich das Erstellen neuer Artikel auf der regulären Einkaufsseite. Bereits gespeicherte Artikel, Bearbeitungsdialoge, Planübertragungen und Projektvariablen werden nicht umgeschrieben. Die Funktion ist unabhängig vom persönlichen Beta-Schalter verfügbar.

Ausgewertet wird nur die erste sichere Mengenangabe am Anfang des Namens. Nachfolgende Zahlen und Maße bleiben Produkttext:

| Eingabe | Menge | Einheit | Artikelname |
| --- | ---: | --- | --- |
| `40, 70 Millimeter Oblaten` | 40 | Stück | `70 Millimeter Oblaten` |
| `2 kg Mehl` | 2 | Kilogramm | `Mehl` |
| `3 Packungen Milch` | 3 | Packung | `Milch` |
| `1,5 kg Mehl` | 1,5 | Kilogramm | `Mehl` |
| `2 x 500 g Mehl` | 2 | Stück | `500 g Mehl` |

Ein Komma ohne anschließendes Leerzeichen gehört zur Dezimalzahl. Ein Trennkomma mit Leerzeichen trennt dagegen die erste Menge vom verbleibenden Namen. Weder weitere Mengen noch Packungsinhalte werden addiert oder multipliziert. Modellbezeichnungen ohne sichere Mengengrenze und leere Restnamen werden nicht automatisch zerlegt.

Eine sofortige Vorschau zeigt das erkannte Ergebnis. Der tatsächlich eingegebene Name und manuelle Felder bleiben beim Tippen unverändert; die Übernahme erfolgt erst beim Speichern. Das verhindert springende Schreibcursor und schrittweises, mehrfaches Entfernen nachfolgender Produktmaße.

## Widersprüche vor dem Speichern klären

Ist eine manuelle Menge beziehungsweise Einheit bereits gesetzt und widerspricht dem erkannten Wert, wird noch **vor** `shopping.add` ein Dialog geöffnet. Ein leeres Feld ist kein Widerspruch. Gleiche Werte werden ohne zusätzlichen Dialog übernommen.

Drei Schaltflächen befüllen die anschließend frei bearbeitbaren Felder:

1. **Erkannte Angabe übernehmen:** bereinigter Name, erste erkannte Menge und Einheit.
2. **Eingestellte Menge verwenden:** bereinigter Name und manuelle Werte; nicht gesetzte Felder werden mit der erkannten Angabe ergänzt.
3. **Originaltext unverändert lassen:** ursprünglicher Name einschließlich aller Zahlen und unveränderte manuelle Mengen-/Einheitenfelder.

Name, Menge und Einheit lassen sich danach direkt im Dialog ändern. Dezimalkomma wird dort unterstützt. Ungültige Mengen und leere Namen sind nicht bestätigbar. Bestätigte Änderungen werden bewusst nicht erneut geparst. Abbrechen erhält den ursprünglichen Formularentwurf; ein Speicherfehler erhält zusätzlich die bearbeiteten Dialogwerte und Details. Ein synchroner Mehrfachklickschutz verhindert parallele identische Einreichungen während derselben laufenden Speicherung.

Der Dialog besitzt einen eigenen vertikalen Scrollbereich und einen getrennten Footer für mobile Bildschirme. Escape, Außenklick und Abbrechen schließen ihn nur, wenn keine Speicherung läuft.

## Einheiten und Bestandsschutz

Es werden vorhandene Haushaltseinheiten per ID verwendet, einschließlich sicherer Synonyme und passender eigener Einheiten. Keine neue Einheit wird durch eine Namenserkennung automatisch angelegt. Eine fehlende oder mehrdeutige Einheit erzwingt den Dialog; die erkannte Variante lässt sich erst nach Wahl einer vorhandenen Einheit bestätigen. Alternativ bleibt der vollständige Originaltext erhalten. Eine Einheit wird niemals still zu einer anderen Einheit konvertiert.

Während einer noch laufenden Einheitenabfrage wird ein erkannter Artikel nicht mit einer geratenen oder fehlenden Einheit gespeichert. Fehler können wiederholt werden. Namen ohne erkannte Mengenangabe bleiben unabhängig davon normal hinzufügbar. Die vorhandene Standardeinheiten-Initialisierung erfolgt erst nach einer erfolgreich geladenen leeren Liste, außerhalb des React-Renderns; anschließend wird der Einheiten-Cache aktualisiert.

Es gibt keine Schemaänderung, Migration oder Bestandsdaten-Korrektur. Die bestehenden serverseitigen Einkaufsberechtigungen, Erstellerprüfung, JSON-Fotobehandlung, gemeinsame Details, Aufgaben-/Projektzuordnungen sowie die Fehler-/Wiederholen-Anzeige der Einkaufsliste bleiben erhalten. Die neuen Texte sind in DE/EN/ES/FR/TR/ZH/AR verfügbar.

## Prüfungen

Die Parser-Regressionen rufen die echte Produktionsfunktion auf. Die React-Tests verwenden die echte Einkaufsseite, Mengeneingabe, Dialoge, tRPC-Hooks und Cacheinvalidierung mit einem vollständig lokalen InMemory-Transport. Der Browserlauf verwendet echte Chromium-Ansichten, Auth-Provider und synthetische Haushalte. Reale API-Aufrufe sind ausdrücklich blockiert; keine echten Haushaltsdatensätze werden für Tests angelegt oder geändert.

Die Abnahme umfasst die drei Nutzerbeispiele, Dezimalkomma, spätere Produktmaße, manuelle Konflikte, Auswahlvarianten, Inline-Bearbeitung, Abbrechen, Speicherfehler, Wiederholen, fehlende/laufend ladende Einheiten und Beta AUS/EIN.

Abschließende Ergebnisse unter Node 24.23.0 und pnpm 10.4.1:

- 50 neue Parser- und 18 neue echte React-/tRPC-Regressionen erfolgreich.
- Gesamte Standardtestsuite: **2.121 Tests in 118 Dateien erfolgreich**, einschließlich bisheriger Lade-/Foto- und Berechtigungstests.
- Nichtinkrementelles TypeScript (`tsc --noEmit --incremental false`), `pnpm lint:i18n` und `pnpm build` erfolgreich.
- **46/46 echte lokale Chromium-Prüfungen** auf 360 und 1280 Pixel Breite mit persönlicher Beta AUS/EIN erfolgreich; kein horizontaler Dialogüberlauf. Keine echten API-Aufrufe, keine JavaScript-Laufzeitfehler und keine ungemockten tRPC-Operationen.
- Alle 18 neuen Übersetzungsschlüssel in sieben Sprachen vollständig; Platzhalter identisch.
- Temporärer Browsereinstieg entfernt, `main.tsx` bytegleich, lokaler Testserver beendet. Alle 683 überwachten Quell-/Konfigurationsdateien während und nach dem Qualitätslauf unverändert.

Die getrennten Laufprotokolle liegen außerhalb des App-Projekts unter `/home/ubuntu/shopping-quantity-recognition/`. Die App-interne Dokumentation enthält absichtlich keine echten Haushaltsdaten oder Zugangsdaten. Die Sicherung erfolgt anschließend als neuer Checkpoint; keine ungefragte Veröffentlichung.

## Bewusste Grenzen

Die Erkennung arbeitet deterministisch, nicht mit einer KI. Sie verarbeitet führende positive Ziffernangaben bis zum bestehenden Datenbankformat `DECIMAL(10,3)`, also höchstens drei Nachkommastellen. Ausgeschriebene Zahlwörter, Brüche und Mengen mitten im Produktnamen werden nicht umgedeutet. Bei chinesischen Einheiten ist eine sichere Trennung zum anschließenden Produktnamen erforderlich. Nicht unterstützte Maße wie `mm` werden ohne passende eigene Haushaltseinheit nicht irrtümlich als Stück entfernt. Eigene Einheiten werden nur anhand vollständiger vorhandener Namen/Kürzel erkannt, nicht durch geratenes Entfernen beliebiger Pluralendungen. Die Tests ersetzen keine produktive Datenbank- oder Netzwerk-Ende-zu-Ende-Prüfung; bestehende Daten wurden nicht verändert.
