# Einkaufsliste: Ladefehler nach dem Hinzufügen ohne Foto

Stand: 7. Dezember 2026. Geprüfter Ausgangspunkt: `ca629bdc`. Die Korrektur wird als eigener Zielcheckpoint gesichert, nicht produktiv veröffentlicht.

## Ursache und tatsächlicher Befund

`getShoppingItems` und `getLinkedShoppingItems` übergaben jeden nicht-null Fotowert an `JSON.parse`. Die JSON-Spalte wird jedoch durch mysql2 bereits dekodiert: Auch ein leeres Array `[]` ist in JavaScript wahr und wurde deshalb erneut geparst. Daraus entstand `Unexpected end of JSON input`; ein bereits dekodiertes Fotoobjekt-Array scheiterte ebenfalls. Ein einziger betroffener Artikel konnte damit seine gesamte Liste blockieren. Bei neuen Artikeln ohne Foto wird über den echten Drizzle-Spaltenstandard gerade dieses leere JSON-Array erzeugt.

Die Oberfläche setzte fehlende Querydaten auf `[]` und unterschied nur Laden beziehungsweise Leerstand. Ein fehlgeschlagener Leseaufruf erschien dadurch als leere Liste. Das Hinzufügen selbst konnte erfolgreich sein, während die anschließende korrekte Cacheinvalidierung erneut am Leseweg scheiterte. Dieser Lese-/Schreibfehler bestand bereits im Zielstand vor der Beta-Integration; eine Beta-Sperre war nicht seine Ursache.

Vor der Korrektur scheiterten zwei von 19 vorhandenen Einkaufslisten im echten DB-Helfer. Nach der Korrektur waren 19 von 19 Listen mit insgesamt 109 Artikeln erfolgreich ladbar. Beide Prüfungen bestanden ausschließlich aus Leseoperationen; es wurden keine Namen, Texte, Bildadressen oder Haushaltsidentitäten in die Prüfergebnisse ausgegeben und keine Testartikel angelegt.

## Gezielte Korrektur

Ein gemeinsamer Deserialisierer verarbeitet die Einkaufsliste und ihre Aufgabenverknüpfungen. Bereits dekodierte Arrays bleiben unverändert, historische JSON-Textwerte bleiben lesbar, fehlende Fotos werden als leeres Array ausgegeben. Details und frühere Einkaufsnotizen werden weiterhin verlustfrei vereinigt. Neue oder bearbeitete Fotos werden als Array an die JSON-Spalte übergeben; Drizzle übernimmt ihre einmalige Serialisierung.

Die Einkaufsoberfläche zeigt echte Ladefehler mit einer sieben-sprachigen Wiederholen-Aktion statt einer fälschlich leeren Liste. Während des Wiederholungs-Transports bleibt der Hinweis samt deaktiviertem Knopf sichtbar. Bereits geladene Cacheartikel werden bei einem später fehlgeschlagenen Refetch nicht ausgeblendet. Fehler beim Hinzufügen behalten Name und Details. Bestehende Mitgliedschaftsprüfungen und persönliche Beta-Grenzen sind unverändert.

Keine Migration, kein Schemaeingriff, keine Änderung vorhandener Artikel oder gespeicherter Fotos. `main.tsx`, Migration 0066 und die serverseitigen Sicherheitsguards sind gegenüber dem Ausgangscheckpoint bytegleich geblieben.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| Neue echte DB-/Routerregressionen | 24/24 erfolgreich; zuvor 19/24 rot gegen den fehlerhaften Produktionscode |
| Neue echte React-/tRPC-/Cachetests | 12/12 erfolgreich, jeweils persönliche Beta AUS/EIN |
| Gesamte datenbankfreie Standardsuite | 2.053 Tests in 116 Dateien erfolgreich |
| Nichtinkrementelles TypeScript | Erfolgreich |
| Übersetzungslinter, sieben Sprachen | Erfolgreich |
| Produktionsbuild, Node 24.23.0 / pnpm 10.4.1 | Erfolgreich; nur bestehender nichtblockierender Bündelgrößenhinweis |
| Lokale Chromium-Browserabnahme | 20/20 erfolgreich, 360-Pixel-Handy und 1.280-Pixel-Desktop |
| Echte DB-Leseprüfung nach Korrektur | 19/19 Listen, 109 Artikel, keine Schreiboperationen |
| Quellstabilität während/nach Gesamtprüfung | Alle 679 beobachteten Quelldateien unverändert |

Die früheren drei Fototests bauten lediglich die Deserialisierung nach und prüften keine echten Produktionshelfer. Sie wurden durch die 24 echten DB-/Routertests ersetzt, einschließlich realistischer JSON-Rundläufe über den tatsächlichen Drizzle-Spaltentyp und den echten Defaultwert. Die zusätzlichen zwölf UI-Tests verwenden die echte Shopping-Komponente, `useCompatAuth`, QueryClient, tRPC-InMemory-Transport, Mutationen und Cacheinvalidierung. Die Identität und seitenfremde Darstellung bleiben synthetische Fixtures. Echte Datenbankverbindungen und HTTP sind in diesen Tests gesperrt.

Die Browserabnahme verwendet die echte Einkaufsseite und den echten UserAuthProvider mit fiktiven Profilen/Haushalten. Hinzufügen und erneutes Laden wurden mit tatsächlichen Touch-/Klickaktionen geprüft, ebenso initiale Ladefehler, Wiederholen mit laufendem Transport, Cacheerhalt bei Refetchfehler und Eingabeerhalt bei Speicherfehler. Null echte API-Aufrufe, keine ungemockten tRPC-Operationen und keine JavaScript-Laufzeitfehler. Der temporäre Einstieg wurde entfernt, der separate Testserver beendet und `main.tsx` unverändert bestätigt.

Nicht ausgeführt wurden schreibende E2E-Tests gegen echte Haushaltsdaten, echte neue Foto-Uploads oder eine produktive Veröffentlichung. Die tatsächliche Datenbank wurde nur lesend geprüft. Die normale Einkaufs-Erstellerprüfung bleibt aktiv und weist fremde Mitglied-IDs weiterhin vor jeder Speicherung ab.
