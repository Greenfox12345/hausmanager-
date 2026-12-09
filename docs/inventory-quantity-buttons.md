# Inventar: Mengenbuttons ohne Dezimalfehler

Stand: 9. Dezember 2026. Ausgangspunkt: Checkpoint `1d8686b1`.

## Fehlerursache

Die Inventarliste liefert MySQL-DECIMAL-Mengen unverändert als Text, beispielsweise `3.000`. Die Kartenbuttons verwendeten diesen Wert direkt in `base + delta * step`. JavaScript hängt bei einem Textwert das Ergebnis an, statt numerisch zu rechnen. Auch eine negative Richtung erzeugt dadurch keinen gültigen numerischen Bestand.

Bei einer bereits numerischen Basis kommt ein zweiter Fehler hinzu: `1.1 - 1` ergibt in JavaScript `0.10000000000000009`. Der gemeinsame Serververtrag prüft maximal drei Nachkommastellen und lehnt diesen Rechenrest zu Recht ab. Die neue serverseitige Bestandsprüfung darf hierfür nicht pauschal gelockert werden.

## Korrektur

`shared/quantityAdjustment.ts` liest gültige Dezimaltexte zunächst numerisch und berechnet die Schritte in ganzen Tausendsteln. Erst das Ergebnis wird für die vorhandene numerische API zurückgewandelt. Inventarkarten und die gemeinsame `QuantityInput` verwenden denselben Helfer. Die bisherigen Schrittweiten bleiben bei 1, 50 und 500; die Untergrenze bleibt null. Die Formulare behalten ihre bisherige Behandlung von null bei einer Absenkung auf null.

Echte Eingaben mit mehr als drei Nachkommastellen werden durch den Helfer nicht still gerundet. Der unveränderte Server lehnt sie weiterhin ab. Negative Mengen, Überläufe, nicht endliche Zahlen und unzulässige Lagerzustände bleiben durch die bestehenden Schutzpfade abgesichert.

Die Inventarkarte übernimmt nach erfolgreichem Speichern den bestätigten Serverbestand in ihren Listencache und entfernt ihren lokalen Vorschauwert. Damit bleibt die Anzeige auch bei anschließendem Refetchfehler korrekt. Bei Speicherfehlern wird nur die optimistische Mengenanzeige zurückgenommen; ein vorhandener Inline-Entwurf bleibt zur Korrektur offen. Ein synchroner Schutz verhindert doppelte Mutationen durch schnelle Mehrfachklicks oder Enter mit unmittelbar folgendem Fokusverlust. Mengenbuttons und Inline-Eingabe verwenden die vorhandenen übersetzten Einheitenbeschriftungen auch für ihre zugänglichen Namen.

## Nachweise

Vor dem Fix scheiterten 26 von 28 neuen Inventar-Regressionen. Nach dem Fix bestehen die auf 32 Fälle erweiterten React-/tRPC-Tests mit Beta aus und ein. Geprüft werden DECIMAL-Texte, Dezimalzahlen, null, Nullgrenze, Schrittweiten, wiederholte Richtungswechsel, erneutes Laden, Inline-Entwürfe, Fehler mit Eingabeerhalt, bestätigte Bestände bei Refetchfehler und Mehrfachereignisse.

54 zusätzliche Helfer-/Serververtragsprüfungen und 33 Tests der echten gemeinsamen React-Eingabekomponente bestehen ebenfalls. Die Helfertests prüfen in Schleifen zusätzlich 24.000 Anpassungen mit Tausendstelresten und validieren die Ergebnisse gegen den echten Serverparser. Die Tests verwenden ausschließlich synthetische Daten; die Inventar-Tests ersetzen nur Identität und seitenfremde Darstellung und verwenden echte React-Query-/tRPC-Hooks mit lokalem Transport. HTTP-Aufrufe sind dort ausdrücklich gesperrt. Es wurde keine Browserabnahme durchgeführt.

Der vollständige Abschlusslauf mit Node 24.23.0 und pnpm 10.4.1 besteht mit 2.240 Tests in 121 Dateien. Nichtinkrementelles TypeScript, Übersetzungslinter und Produktionsbuild wurden ebenfalls erfolgreich ausgeführt. Die migrierte Vorschau liefert die Inventarseite und das JSON-Routenmanifest über den Vorschau-Proxy jeweils mit HTTP 200 aus.

## Erhaltene Schutzgrenzen

`server/lib/inventoryQuantity.ts`, der gemeinsame DB-Schreib-/Reconcile-Pfad, der Inventarrouter, das gesamte Drizzle-Schema und der persönliche Beta-Hook sind unverändert. Es gab keine Migration, keinen Zugriff auf echte Bestandsdaten und keine produktive Veröffentlichung.

Die technische Vorschau wurde für die neue Webdev-Verwaltung mit dem vorhandenen Startskript und Node 24.23.0 eingerichtet. Das Routenmanifest übernimmt ausschließlich die vorhandenen Seitenrouten; die Projektmetadaten verwenden das bereits konfigurierte öffentliche App-Logo. Repository, Framework und Abhängigkeiten wurden nicht ersetzt.
