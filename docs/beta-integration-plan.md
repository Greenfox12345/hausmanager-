# Persönliche Beta-Integration – Umsetzung und Abnahme

Stand: 6. Dezember 2026. Die Integration ist umgesetzt und geprüft. Dieser Bericht ersetzt den früheren Arbeits-/Delegationsplan; die vollständigen Entscheidungen für alle 154 Quelländerungspfade bleiben unten erhalten. Abschluss erfolgt mit dem zugehörigen Zielcheckpoint, ohne Veröffentlichung.

## 1. Tatsächlicher Endstand

### Grundlage und Schutz der Zielentwicklung

Ausgangspunkt ist Zielcheckpoint `36eb91403192bfb0b6e5f07ae4eb2e34d16922f7`. Übertragen wurden die fachlichen Änderungen zwischen Basis `7b95edf16f9b9c30b652742c8276d3b3e4384a1a` und Quelle `6021f0c12bb7ad5e9745c7c16879f9c406f12cdd` aus Haushaltsmanager Copy. Alle 1.072 Snapshot-Dateien wurden vorab nach Größe und SHA256 geprüft; alle 154 Änderungspfade wurden mit Basis und Ziel verglichen. Kein pauschales Kopieren oder Anwenden des Gesamtpatches. Bereits gleichwertige/neuer entwickelte Zieldeltas wurden erhalten.

Die neuere Bilanz einschließlich Belegfotos und bereits erfolgter Ausgleichszahlungen, Aufgabenrechte und Vorschläge, datumstabile Rotation, Projekt-/Planvariablen, gemeinsame Einkaufsdetails, Plankiste und Plansack bleiben erhalten. Notwendige Sicherheits- und Datenkonsistenzprüfungen gelten auch ohne Beta. Die historischen offenen Aufgaben außerhalb dieses Auftrags wurden nicht pauschal als erledigt markiert.

### Persönliche Freigabe und Datenschutz

`users.betaEnabled` speichert die persönliche Entscheidung serverseitig, `NOT NULL DEFAULT false`. Der Schalter liegt im persönlichen Profil, ist sieben-sprachig und schaltet keine anderen Personen frei. Keine Admin-, Demo- oder Haushalts-Ersteller-Ausnahme. Nur bestätigte aktuelle Identität, persönliche Freigabe und eigene aktive Mitgliedschaft erlauben neue Haushaltsfeatures. Fehlend, ladend, Refetch, Fehler oder Profilwechsel bleiben gesperrt.

`requirePersonalBeta`, der Beta-unabhängige `requireOwnActiveMember` und `requireBetaMember` verwenden frische Daten und die reale `ctx.user.id`. Fremde, inaktive oder falsch zugeordnete Mitglied-IDs sind kein Akteursnachweis. Mutationen prüfen erneut innerhalb derselben Transaktion in konsistenter Sperrreihenfolge Nutzer → Mitglied → Fachobjekt. Der Profilschalter adressiert ausschließlich die eigene Person.

`UserAuthContext`, `useBetaAccess` und der Routenguard binden Freigabe an eine Authgeneration. AUS widerruft sofort, beendet neue Nutzung, bricht laufende Featurequeries tatsächlich ab und entfernt gezielt Beta-Caches. Neue Navigation, Homeblöcke, Mitgliederstatistik, Gartenroute sowie Lagerteile sind gesperrt; normale Inventar-, Einkaufs-, Bilanz-, Aufgaben- und Haushaltsfunktionen bleiben erreichbar. Wiedereinschalten benötigt erneut einen aktuellen Nachweis. Bereits abgeschlossene atomare Writes werden nicht nachträglich gelöscht. Ausschalten löscht keine Beete, Pflanzen, Fotos, Bestände, Chargen oder Aktivitäten.

### Fachlicher Umfang

Profi-Lager: alle 36 Quell-APIs plus expliziter einmaliger Managerbootstrap; Lagerorte, getrennte Bestände und Bewegungen, Mindestbestand, Barcode/Kamera/Dauerscan, Rückbuchung, Inventur, Chargen/Ablaufdaten, Beschaffung/Prognose, Lieferantenpreise, Etiketten und Export. Fehlende Rolle bleibt `viewer`. Bootstrap verlangt persönliche Beta, eigene aktive Mitgliedschaft, tatsächliche Haushalts-Erstellung und keinerlei vorhandene Lagerberechtigungen; kein Schreibeffekt beim Lesen.

Ein gemeinsamer transaktionaler Mengen-/Chargenvertrag bewahrt Altbestände und stimmt auch normale Mengenedits bei Beta AUS ab. Keine stillen Null-, Lost-Update- oder Chargenverluste; unauflösbare historische Konflikte werden ausdrücklich gemeldet. Caches für Orte, Chargen, Bewegungen und Rollen werden passend aktualisiert. Scanner, imperative Resolver und Druckfenster werden bei Widerruf/Wechsel/Unmount bereinigt; Rollenherabstufung sperrt die alte Manageroberfläche bis zur Bestätigung.

Garten: alle 23 APIs, vier Beettypen, Pflanzenenzyklopädie/Hierarchie/Fotos/Mischkultur/Ernte sowie vollständiger Beetplan. Einzelpflanze, Kräuterfläche und Feldabschnitt bleiben erhalten. Tatsächliche Maße sind von Pflanzen-Mindestmaßen getrennt. Vier Eckgriffe mit fester Gegenecke, acht 45°-Stufen, Inline-Maße, Verschieben, geplant/gepflanzt, historische Maße und mobile Pointerbedienung sind abgesichert. Neue Standardpflanzen/-hinweise sind kanonisch stabil und sieben-sprachig, bestehende Benutzerinhalte werden nicht umgeschrieben.

Aktivitäten/Benachrichtigungen/Mitglieder: additive strukturierte Texte und Sicherheitsprüfungen, eigene aktive Einkaufs-Erstellerbindung, atomare eigene Profil-/Mitgliedsfotosynchronisierung und neue separat gesperrte Mitgliederstatistik. Der gemeinsame Sichtbarkeitsvertrag filtert neue Beta-Ereignisse vor Zählung/Pagination und reduziert zusätzliche Beta-Details alter Normalereignisse. Der normale Verlauf einschließlich Bilanz, Belegen, Ausgleichen und Aufgabenabhängigkeiten bleibt nutzbar.

### Migration – tatsächlich angewendet

Die neue zielseitig generierte `0066_lowly_warlock.sql` enthält genau 78 additive Anweisungen: 18 Tabellen, 59 Fremdschlüssel und die persönliche false-Präferenz. SHA256 `eb9e8122347296340b88b035096094e8f6370ca2d7739aac8562a3134078a059`. Keine Quellmigrationen, Quellsnapshots oder Quelljournalübernahme; das Zieljournal wurde nur angehängt und alte Migrationsdateien blieben bytegleich. Keine Drops, Bestands-DML, Seeds oder Testdatensätze.

Die Zielmigration wurde vollständig gelesen und mit 428 Offlineprüfungen geprüft. Nach einem Werkzeug-Zeitlimit wurden erst reale Metadaten geprüft und anschließend ausschließlich acht fehlende Fremdschlüssel plus die Beta-Spalte ergänzt; keine blinde Wiederholung. Die reale Nachprüfung bestand 1308 Strukturprüfungen: alle 18 Tabellen/59 Fremdschlüssel/Typen/Indizes/Regeln, false/viewer und die unveränderten 496 Altspalten, 159 Altindexspalten und 98 Altfremdschlüssel. Im Ziel gab es keine historische Bepflanzungstabelle, daher kein verlustreicher Flächenumbau und kein notwendiges Rename.

### Abnahme und gezielte Nachbesserungen

Der erste echte Browserlauf fand einen tatsächlichen tRPC-Utils-Proxyfehler: callable Router wurden fälschlich als Blattfunktionen behandelt. Die Ursache ist behoben und mit echtem tRPC-Client/QueryClient abgesichert; die finale Browserprüfung verlangt erfolgreiche Mutationcallbacks ohne diagnostische Ersatzneuladung. Die fünf konkret gefundenen Lager-Lifecycle-/Cache-/Druck-/Scanner-/Rollenpunkte wurden ebenfalls korrigiert und mit gezielten Regressionstests abgesichert.

Endgültig unter Node v24.23.0 / pnpm 10.4.1: **2020 datenbankfreie Tests in 115 Dateien bestanden**, vollständige nichtinkrementelle TypeScriptprüfung ohne Fehler, i18n-Linter erfolgreich und Produktionsbuild erfolgreich. Alle bestehenden Aufgabenrechte-/Vorschlags-/Bilanz-/Beleg-/Ausgleichstests bleiben im Standardlauf. Ausschließlich DB-Integrationsdateien sind vom Standardlauf ausgeschlossen; der frühe Dummy-DB-/Credentialschutz ist aktiv. Vier ältere Shoppingfixtures wurden ausschließlich für echte eigene aktive synthetische Mitgliedschaften/Parent-Child-FKs angepasst; Assertions und Guards wurden nicht abgeschwächt.

Echte lokale Chromium-Abnahme auf 360×800 und Desktop: **71/71 Prüfungen bestanden**, keine JavaScript-/Mutationcallbackfehler, null echte API-Aufrufe, unveränderte Quellen während des Laufs. Beta AUS/EIN/unknown/loading, zwei Personen im selben Haushalt, A–B–A, Ausschalten/Wiedereinschalten, Datenerhalt, echte AbortSignals, normale Inventar/Bilanz, tatsächliche Home/AppLayout-/Gartenrouten und sieben Sprachen wurden geprüft. Der temporäre Testeingang ist entfernt, `main.tsx` bytegleich, isolierter Testserver beendet.

Zusätzlich tatsächlich geprüft: native CODE128-Druckfenster mit Sprache/RTL und getrenntem Opener, Schließung bei AUS/Sprachwechsel, französische UI-Mengenformatierung bei deutschem Browser, virtuelle Chromium-Kamera samt real beendetem MediaStream sowie acht echte abgebrochene Inventardetail-Lagertransporte ohne späte Cachebefüllung. Der Lauf fand außerdem eine schon vorhandene überbreite Inventar-Aktionsleiste; ihre Knöpfe brechen jetzt mobil um, und der Browser verlangt ausdrücklich die reale 360-Pixel-Dokumentbreite statt des durch Überlauf vergrößerten innerWidth-Werts.

### Grenzen und Laufzeit

Die Browserabnahme arbeitet absichtlich mit ausschließlich lokalen fiktiven Daten und echtem Frontend/QueryClient, nicht mit echten Haushaltsdaten oder realem Login. Fachliche Serverberechtigungen/Persistenz-/Rollbackverträge sind durch datenbankfreie echte Routertests mit ausgewerteten Prädikaten abgesichert; reale DB-E2E-Schreibtests wurden mangels separater ausdrücklich bereitgestellter Testdatenbank nicht ausgeführt. Der tatsächliche DB-Strukturabgleich ist separat belegt. Eine physische Handykamera und ein physischer Drucker wurden nicht verwendet.

Die Browserkonsole ist nicht vollständig leer: blockierte externe Fonts und der bereits in `36eb9140` vorhandene Hinweis auf verschachtelte Links in der unveränderten unteren Navigation sind dokumentiert. Es wurden keine neuen JavaScript-Laufzeit- oder Mutationcallbackfehler gefunden. Die gesamte bestehende Anwendung wurde weder vollständig visuell übersetzt abgenommen noch im Rahmen dieses Auftrags pauschal umgebaut.

Die neuen Scannerpakete verlangen Node ≥24; `package.json` und `.nvmrc` dokumentieren dies, geprüft wurde Node 24.23.0. Vor einer späteren Veröffentlichung muss die Ziel-Build-/Laufzeit dies erfüllen. Der Build meldet weiterhin große JavaScript-Bündel als Optimierungshinweis, nicht als Fehler. Es wurde nicht produktiv veröffentlicht.

## 2. Vollständige Dateientscheidungen für alle 154 Manifestpfade

Die nachfolgenden Register übernehmen die sechs Analyseentscheidungen; `todo.md` ergänzt die eindeutige Hauptagentenzuständigkeit. Der Grundtext präzisiert das tatsächliche Merge-/Erhaltungsdelta. Subdelta-Entscheidungen im Analysebericht bleiben bindend. Referenzen begründen keine Schreibfreigabe.

### 2.1 Core — 39 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `drizzle/0050_kind_jetstream.sql` | reference-only | Historische Plansack-/Projekt-DDL bereits vorhanden/target-newer; nicht kopieren oder ausführen. |
| `drizzle/0051_lowly_thaddeus_ross.sql` | reference-only | Frühe vier Lagertabellen nur fachliche Referenz; finale neue Zieldefinition und kurze FKs. |
| `drizzle/0052_lovely_scourge.sql` | reference-only | Physische JSON-defaults fehlen im Ist-Ziel bereits; Runtime-defaults separat, kein blindes DDL. |
| `drizzle/0053_cultured_robbie_robertson.sql` | reference-only | Gegenbuchungsbezug in finalem Schema modellieren, kein historisches SQL importieren. |
| `drizzle/0054_equal_hemingway.sql` | reference-only | Unique-Gegenbuchung in Endschema sichern, nicht ausführen. |
| `drizzle/0055_salty_sandman.sql` | reference-only | Advanced-Lager/Standortbaum bündeln; unsicheren manager-default verwerfen. |
| `drizzle/0056_perpetual_dreadnoughts.sql` | reference-only | Frühes Gartenmodell nicht statt finaler Mindest-/Istmaße verwenden. |
| `drizzle/0057_gigantic_hydra.sql` | reference-only | Saisonpflege im Endschema, keine SQL-Kopie. |
| `drizzle/0058_new_blockbuster.sql` | reference-only | Doppelte ADD-footprintKind-Anweisung; final direkt plant/area/field. |
| `drizzle/0059_polite_thor_girl.sql` | reference-only | Pflanzenprofildelta im Endschema bündeln. |
| `drizzle/0060_magenta_ricochet.sql` | reference-only | Historische Bepflanzungs-Istfläche nicht mit Pflanzenminimum verwechseln. |
| `drizzle/0061_cheerful_silver_centurion.sql` | reference-only | Anzeigename im Endschema. |
| `drizzle/0062_same_redwing.sql` | reference-only | Parent/Foto, keine historische minimumHeightCm-Neuanlage. |
| `drizzle/0063_special_rhino.sql` | reference-only | Enzyklopädie-Minimum bleibt garden_plants.minimumAreaCm2. |
| `drizzle/0064_normal_tigra.sql` | reference-only | Drehung und Mindestseitenmaße in Endschema. |
| `drizzle/0065_sloppy_sabra.sql` | reference-only | Kollision mit Ziel-0065_fancy_mercury; nur Feld-/Abstandsfachdelta. |
| `drizzle/0066_wild_justice.sql` | reference-only | Datenbewahrendes Rename als Referenz; keine DROP+ADD-Umbenennung. |
| `drizzle/meta/0050_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0051_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0052_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0053_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0054_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0055_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0056_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0057_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0058_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0059_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0060_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0061_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0062_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0063_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0064_snapshot.json` | reference-only | Quellsnapshot nicht übernehmen. |
| `drizzle/meta/0065_snapshot.json` | reference-only | Ziel-Ausgleichssnapshot keinesfalls ersetzen. |
| `drizzle/meta/0066_snapshot.json` | reference-only | Finales Quellmodell nur Kontrolle, lange FK-Namen beachten. |
| `drizzle/meta/_journal.json` | reference-only | Quelljournal kollidiert; niemals kopieren/ersetzen. |
| `drizzle/schema.ts` | merge | 18 Tabellen, drei Runtime-JSON-defaults, persönliche false-Präferenz, viewer, kurze FK-/Unique-Namen additiv; sämtliche neueren Zieldefinitionen erhalten. |
| `server/db.ts` | merge | Zwei Statistikhelper additiv; Transaktionskontext/Details/Datumstermin-/Abhängigkeiten behalten; neuer scalar-Betaleser und vereinbarter kompatibler Mengenpfad ausschließlich hier/Core. |
| `server/db.member-statistics.test.ts` | import | Reine Statistikprüfung plus leere/null/unsortierte Daten und Maximum; keine reale DB. |
| `server/routers.ts` | merge | Spät warehouse/warehouseAdvanced/garden additiv registrieren; balance und alle Zielrouter behalten. |

### 2.2 Beta — 10 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `client/src/App.tsx` | merge | Gartenroute vor Mount sperren, Hashvarianten; Bilanz-/Inventar-/Aufgaben-/Projekt-/Providerpfade bewahren. |
| `client/src/components/AppLayout.test.tsx` | merge | Zwei Quellfälle plus sichere Freigabe-/Identitäts-/Normalinventar-/Bilanz-/Aktivitätsregressionen; Zielmocks vollständig. |
| `client/src/components/AppLayout.tsx` | merge | Gartenlink und letzten Profi-Lagerblock zusätzlich; normale Inventar/Bilanz und App-Open-Zielaktivitäten behalten. |
| `client/src/contexts/UserAuthContext.test.ts` | merge | Drei Storage-Parsertests plus ungültige IDs/Authgeneration/Cache-/Antwortwechsel; Lifecycle ggf. neuer eindeutig benannter tsx-Test. |
| `client/src/contexts/UserAuthContext.tsx` | merge | Robusten Parser und einen identitätsgebundenen Gate-/Cachevertrag; normale Onboarding-/Demoauth nicht umschreiben. |
| `client/src/pages/Home.test.tsx` | merge | 14 Funktionsfälle mit bestätigtem EIN, plus AUS/unknown/loading/Widerruf/Normalkarten/Bestandserhalt. |
| `client/src/pages/Home.tsx` | merge | Neue zusätzliche Blöcke unten; sechs Queries, Mutationen, Dialoge, Export und Rollen sicher; normale Inventar-/Bilanzkarten bleiben. |
| `server/routers/auth.ts` | merge | Statistik nur household.getMemberStatistics mit requireBetaMember; neuere activityId-Haushaltsfilter behalten; normale History nur neue Zusatzsichtbarkeit reduzieren. |
| `server/routers/userProfile.photo-sync.test.ts` | merge | Own-userId-Prädikate, Routerintegration, Transaktionsrollback, fremde Mitglieder und Beta-Unabhängigkeit mit DB/Storage-Mocks. |
| `server/routers/userProfile.ts` | merge | Eigene Fotos atomar synchronisieren, persönlichen Getter/Setter; normale Profil-/Passwort-/Fotos bleiben bei AUS. |

### 2.3 Warehouse — 28 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `client/src/components/BarcodeLabel.tsx` | import | Reines Code128-SVG, nur Beta-Unterbaum; lokalisierte ARIA und jsbarcode. |
| `client/src/components/BarcodeScannerDialog.test.tsx` | merge | Kamera/Dauerscan plus AUS/Abbruch/verspäteter Start/Timer/Profilwechsel. |
| `client/src/components/BarcodeScannerDialog.tsx` | merge | Scanner/Feedback erhalten, aktuelle Freigabe vor Callback; Stream/Timer auch bei verspäteter Decoderauflösung stoppen. |
| `client/src/components/QuickStockUpdateDialog.test.tsx` | merge | Zugang/Notiz plus Beta/Rolle/Abgang/Korrektur/ungültiger Kontext. |
| `client/src/components/QuickStockUpdateDialog.tsx` | merge | Schnelle Buchung/Notiz sicher; Cachekonsistenz ohne neue Beta-Folgequery nach Widerruf. |
| `client/src/components/WarehouseAdvancedItemSection.test.tsx` | merge | Charge/Lieferant/Preis/Etiketten plus Beta/Rolle/Escaping/ungültige Zahlen. |
| `client/src/components/WarehouseAdvancedItemSection.tsx` | merge | Alle sechs Queries und Handler gesperrt, effektive Rollen, sichere lokalisierte Druckansicht. |
| `client/src/components/WarehouseAdvancedPanels.test.tsx` | merge | Inventur/Rollen plus IDs/Beta/Nullrolle; falschen resolveBarcode-Mock berichtigen, Scan wirklich testen. |
| `client/src/components/WarehouseInventoryPanel.tsx` | merge | Scan/Zählung/Soll-Ist/Korrektur/Abschluss; Blur und stale Zählschreibungen sicher. |
| `client/src/components/WarehouseManagementSection.tsx` | merge | Orte/Bestände/Minimum/Barcode/Bewegungen; vier Queries, Handler, Rollen, Archiv-/Hierarchieprüfung. |
| `client/src/components/WarehouseMovementTrendChart.tsx` | import | Reine Recharts-Propsanzeige, nur Beta mounten; ARIA lokalisieren und Einheiten trennen. |
| `client/src/components/WarehousePermissionsPanel.tsx` | merge | manager-Nullfallback entfernen; bestätigte effektive eigene Rolle und expliziten Bootstrap getrennt bedienen. |
| `client/src/lib/warehouseHistoryExport.test.ts` | merge | CSV/HTML plus negative Korrektur, führende Steuerzeichen, RTL/historische Daten. |
| `client/src/lib/warehouseHistoryExport.ts` | merge | BOM/CSV/HTML sicher, Vorzeichen erhalten, Formelinjektion nach Leer-/Steuerzeichen neutralisieren. |
| `client/src/lib/warehouseMovementTrend.test.ts` | merge | Rekonstruktion/Einheiten plus Zeitfenster/Zukunft/initial/reversal/Bestand ohne Bewegung. |
| `client/src/lib/warehouseMovementTrend.ts` | merge | Bewegungen außerhalb Ausgabefenster nicht in Eröffnungsdelta einrechnen. |
| `client/src/pages/Inventory.tsx` | merge | Nur Scan-/Minimumzusätze Beta-sperren; normale Inventarfunktion und Query bleiben. |
| `client/src/pages/InventoryDetail.tsx` | merge | Nur zwei neue Lagersektionen bei eigener Haushaltszuordnung/EIN; normale Details/Edit/Ausleihe/Fotos erhalten. |
| `server/lib/warehouse.test.ts` | import | Sechs reine Barcode-/Delta-/Minimumfälle, DB-frei. |
| `server/lib/warehouse.ts` | import | Reine Barcode-/Mengen-/Deltahelfer; validierte Routerinputs nötig, keine eigene Freigabe. |
| `server/lib/warehousePermissions.test.ts` | merge | Rangfolge plus missing/invalid/viewer und kein Client-ID-Aufwerten. |
| `server/lib/warehousePermissions.ts` | merge | Gemeinsame effektive Rolle/Hierarchie, viewer-Fallback und keine implizite Ersteller-/Adminrolle. |
| `server/lib/warehousePlanning.test.ts` | import | Drei reine Vorschlags-/Prognosefälle. |
| `server/lib/warehousePlanning.ts` | import | Reine Planung, Datenzuführung netto und einheitenkorrekt. |
| `server/routers/inventory.ts` | merge | Strukturierte Audit-/Sichtbarkeitsdeltas; Auth/Tenant/Mengen immer sicher, normale APIs nie Beta-global sperren. |
| `server/routers/warehouse.test.ts` | merge | 22 Quellfälle mit echten User/Beta/Aktiv/Rollenfixtures; fremde memberId nicht als Sollfreigabe. |
| `server/routers/warehouse.ts` | merge | Alle 17 APIs requireBetaMember plus Rollen/Tenant; Bestands-/Gegenbuchungs-/Archiv-/Hierarchiekonsistenz. |
| `server/routers/warehouseAdvanced.ts` | merge | Alle 19 APIs absichern; SupplierItem-Tenant/Artikel, Chargen/Inventur atomar; expliziter bootstrapManager zusätzlich. |

### 2.4 Garden — 15 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `client/src/components/GardenBedCanvas.geometry.test.ts` | import | Alle Gegenecken/acht Drehstufen/anisotrope Geometrie erhalten. |
| `client/src/components/GardenBedCanvas.tsx` | merge | Drei Flächenarten, Istmaße, Inline/Verschieben/mobile Bedienung; eigene Query/Mutation und Pointer-/Dialognachläufer sperren. |
| `client/src/components/PlantEncyclopedia.tsx` | merge | Hierarchie/Foto/Mischkultur; Profilquery, Sync/FileReader/Mutationen persönlich und snapshotgebunden. |
| `client/src/pages/Garden.test.tsx` | merge | 46 Quellfälle mit Gate-/Queryoptions-Spies, AUS/EIN/Loading/Wechsel/Nachläufern. |
| `client/src/pages/Garden.tsx` | merge | Neue Oberfläche vollständig; direkte Route/Hash, vier Queries und alle Handler vor IDs-only-Freigabe schützen. |
| `docs/garten-quellen.md` | reference-only | Provenienz/Orientierung ohne erneute Quellenrecherche oder automatische Datenwirkung. |
| `mischkultur_quellen.md` | reference-only | Widersprüchliche Konsolidierungsnotizen nur Fachkontext, keine harte Verbotslogik. |
| `server/lib/gardenCompanionReference.test.ts` | merge | Zwei Referenztests plus sprachfähige Hinweise/kanonische Eindeutigkeit/Nichtüberschreiben. |
| `server/lib/gardenCompanionReference.ts` | merge | 72 Partnerregeln, stabile kanonische Zuordnung und sieben-sprachige neue Standardhinweise. |
| `server/lib/gardenEncyclopediaProfiles.test.ts` | merge | 50 Profile/neun Varianten plus Elternreihenfolge und sprachfähige neue Standarddaten. |
| `server/lib/gardenEncyclopediaProfiles.ts` | merge | Profile/Minimumseiten erhalten; Anzeige von kanonischer Identität trennen, keine alten Benutzerinhalte überschreiben. |
| `server/lib/gardenHarvest.test.ts` | import | Drei reine Erntefensterfälle. |
| `server/lib/gardenHarvest.ts` | import | Seiteneffektfreie Ernteberechnung, API-Aufrufer prüft Beta. |
| `server/routers/garden.test.ts` | merge | 16 DB/Storage-Mockfälle plus Auth/Beta/eigene aktive SQL-Prädikate; spacingCm-Altfixture korrigieren. |
| `server/routers/garden.ts` | merge | Alle 23 APIs an frische persönliche Beta/eigenes aktives Mitglied; Seed/Sync/Fotos und Tenant-/Maß-/Status-/Erntekonsistenz sichern. |

### 2.5 Activities — 20 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `server/activityTexts.ts` | import | 418 additive Zeilen/sieben Sprachen, Lager/Garten und neue Audittexte; bestehende Zielhelper nicht ersetzen. |
| `server/activityTexts.test.ts` | import | Reine Quelltests plus echte Sprach-/Aktionszweige und Arabischqualität. |
| `server/notificationHelpers.ts` | merge | Präferenzprüfung bereits gleichwertig; einen Purehelper, Nullish/result-Deltas gezielt; neuere Dedupe-/Termintexte behalten. |
| `server/notificationHelpers.test.ts` | import | Pure-Präferenzen plus tatsächliche Dedupe-/Insertunterdrückung mocken. |
| `client/src/components/TaskDetailDialog.tsx` | merge | Nur Kontext in drei Rotationsaufrufen; Aufgabenrechte/Vorschläge/Runtime/Belege/Bilanz unberührt. |
| `client/src/pages/History.tsx` | already-equivalent | Quell-Voraussetzungen/Folgeaufgaben sind vorhanden: kein zweiter Query/Block. Separater neuer Sichtbarkeitsanschluss nach dem zentralen Sichtbarkeitsvertrag, bestehende History/Bilanzteile unverändert. |
| `client/src/pages/Members.tsx` | merge | Nur neue Statistikkarte/-query hinter Hook und sichere household.getMemberStatistics. |
| `client/src/pages/Plankiste.tsx` | target-newer | Ziel vollständigere Details/Variablen/Lokalisierung; Quelltextersetzungen verwerfen, Seite unverändert. |
| `server/routers/borrow.ts` | merge | Abholstatus/-objekt/-log und Rückgeber-Snapshot, ctx.user/eigener aktiver Akteur vor Write; normal unabhängig von Beta. |
| `server/routers/calendar.ts` | merge | Haushalts-/Objektbindung und Snapshots, Ziel metadata.calendar beibehalten. |
| `server/routers/householdManagement.ts` | merge | Neun zusätzliche Logs, sichere Akteure/Verwaltungsrechte und reguläre Foto-Erstell-/Beitrittsdeltas. |
| `server/routers/neighborhood.ts` | merge | Akteur/Zielhaushalt/Pending plus Aktivstatus und Rennen; normale Verbindung nicht Beta-blockieren. |
| `server/routers/notifications.ts` | merge | Zusätzliche Logs strukturiert lokalisiert; Ziel DND/taskDueReminderDays/App-Open-Dedupe bewahren, Akteur/Empfänger trennen. |
| `server/routers/planBag.ts` | merge | Zwei Importlogs, Bagbesitz und aktiver eigener Zielakteur; Ziel-Snapshot-/Detailsadapter erhalten. |
| `server/routers/planTemplates.ts` | merge | Vorlagen-/Instanzbindung, Unterobjekte an dieselbe Instanz, Logs; Ziel Runtime/Details/Variablen behalten. |
| `server/routers/projects.ts` | merge | Nur Snapshots/Tenantvorprüfungen/lokalisierte Start-/Phasenlogs; neuere Graph-/Variablenlogik und normale Dependencies erhalten. |
| `server/routers/shopping.creator.test.ts` | import | Pure-Erstellerprüfung plus Routermock für fremdes aktives Mitglied im selben Haushalt. |
| `server/routers/shopping.ts` | merge | Erstellerprüfung immer und ctx.user-gebunden, Metadaten additiv; komplette neuere Beleg-/Bilanz-/Einkaufstransaktion erhalten. |
| `server/routers/taskOccurrenceItems.ts` | merge | Sammelentfernung/Ausleihänderung, eigene Mitgliedschaft und Ziel-Aufgabenrechte vor Mutation, Mehrhaushaltsakteur korrekt. |
| `server/routers/tasks.ts` | merge | Elf Logging-Deltas und begrenzte Sprachkorrektur; Aufgabenrechte/Batchfilter/Vorschläge/Bilanz/Datumsterminnoten unverändert. |

### 2.6 Resources — 41 Pfade

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `client/public/locales/ar/common.json` | merge | Vier nav-Keys und Beta, 13 Ziel-Extras erhalten. |
| `client/public/locales/ar/garden.json` | merge | 187 neue Keys plus zwei fehlende und arabische Pluralkategorien. |
| `client/public/locales/ar/inventory.json` | import | 208 Lagerblattschlüssel additiv, normale Inventartexte unverändert. |
| `client/public/locales/ar/members.json` | import | Vier statistics-Keys additiv. |
| `client/public/locales/de/borrows.json` | target-newer | Ziel approvalNote mit optionaler Nachricht erhalten. |
| `client/public/locales/de/common.json` | merge | Vier nav plus Beta; sieben Quellkeys bereits gleichwertig, Aktivitätszieltexte erhalten. |
| `client/public/locales/de/garden.json` | import | 189 Gartenkeys und zusätzliche Accessibility, drei Flächenarten/Istminimumtrennung. |
| `client/public/locales/de/inventory.json` | import | 208 warehouse-Keys, kein normaler Inventarersatz. |
| `client/public/locales/de/members.json` | import | Vier Statistikkeys. |
| `client/public/locales/de/plankiste.json` | merge | noCategory additiv; 24 gleichwertige und vier target-newer Werte erhalten; adoptTitle statt Alias. |
| `client/public/locales/de/shopping.json` | target-newer | Neuere Details/Transfers/Projekt-/Aufgabenverknüpfungen unverändert. |
| `client/public/locales/en/borrows.json` | target-newer | Approval note (optional) im Ziel erhalten. |
| `client/public/locales/en/common.json` | merge | Vier nav/Beta, Ziel Sign in/Extras behalten, gleichwertige Keys nicht doppeln. |
| `client/public/locales/en/garden.json` | import | 189 Gartenkeys additiv. |
| `client/public/locales/en/inventory.json` | import | 208 Lagerkeys additiv. |
| `client/public/locales/en/members.json` | import | Vier Statistikkeys additiv. |
| `client/public/locales/en/plankiste.json` | merge | noCategory, Ziel-Details/Variablen/24 äquivalente/vier neuere Werte erhalten, kein Titelalias. |
| `client/public/locales/en/shopping.json` | target-newer | Item details (optional) und neuere Transfer-/Verknüpfungstexte bewahren. |
| `client/public/locales/es/common.json` | merge | Vier nav/Beta plus Erhalt 13 Ziel-Extras. |
| `client/public/locales/es/garden.json` | merge | 187 Keys plus beds.plantings/encyclopedia.minimumArea auf Spanisch. |
| `client/public/locales/es/inventory.json` | import | 208 warehouse-Keys, bestehende spanische Extras erhalten. |
| `client/public/locales/es/members.json` | import | Vier statistics-Keys, Zielmitgliedstexte erhalten. |
| `client/public/locales/fr/common.json` | merge | Vier nav/Beta, Ziel-Extras erhalten. |
| `client/public/locales/fr/garden.json` | merge | 187 Keys plus zwei fehlende auf Französisch. |
| `client/public/locales/fr/inventory.json` | import | 208 warehouse-Keys additiv, keine englische Gesamtkopie. |
| `client/public/locales/fr/members.json` | import | Vier statistics-Keys. |
| `client/public/locales/tr/common.json` | merge | Vier nav/Beta, Ziel-Extras erhalten. |
| `client/public/locales/tr/garden.json` | merge | 187 Keys plus zwei fehlende auf Türkisch. |
| `client/public/locales/tr/inventory.json` | import | 208 warehouse-Keys additiv. |
| `client/public/locales/tr/members.json` | import | Vier statistics-Keys; separate vorbestehende voteRetracted-Lücke nur Befund. |
| `client/public/locales/zh/common.json` | merge | Vier nav/Beta, Ziel-Extras erhalten; 57 bestehende ZH-Lücken getrennt dokumentiert. |
| `client/public/locales/zh/garden.json` | merge | 187 Keys plus zwei fehlende auf Chinesisch. |
| `client/public/locales/zh/inventory.json` | import | 208 chinesische warehouse-Keys additiv. |
| `client/public/locales/zh/members.json` | import | Vier statistics-Keys. |
| `client/src/index.css` | merge | Garten-scoped Touchregeln; keine globalen Drag-/ARIA-important-Regeln. |
| `client/src/lib/i18n.ts` | merge | garden additiv, balance/plankiste und sieben Codes/Sync-Locale behalten. |
| `package.json` | merge | Sechs Pakete additiv; sichere Zielstarter/test:unit/Versionen/Overrides erhalten. |
| `pnpm-lock.yaml` | merge | Neue Paket-/Peergraphen additiv, vorhandene Versionen/Patchhash bewahren; Engine lösen. |
| `vitest.config.ts` | merge | Automatic JSX und Client-Includes; Integration-Exclude/lint-i18n-Test erhalten. |
| `vitest.integration.config.ts` | target-newer | Ziel *.integration.test.ts/Setup/NODE_ENV behalten; nicht ausführen. |
| `vitest.setup.ts` | merge | Ziel-ProduktionsDB-/TestDB-Schutz vollständig und vor Import wirksam, ResizeObserver unabhängig vom Return. |

### 2.7 Main — 1 Pfad

| Pfad | Entscheidung | Integrationsdelta / Schutz |
|---|---|---|
| `todo.md` | merge | Ausschließlich Main pflegt Umfang, Prüfstatus, Prüfnachweise und angewandte Zielmigration im vorhandenen Zieltodo; Quelltodo nur Kontext, kein Ersatz. |

## 3. Testmatrix und Freigabekriterien

Alle neuen Tests sind datenbankfrei: Purehelper, gemockte Router/DB/Storage und jsdom mit echten kontrollierten QueryClients/Deferred Promises. Ein bloßes Zählen von Mock-where-Aufrufen oder ein UI-Snapshot beweist keine SQL-Akteursbindung beziehungsweise Request-Cancellation.

| Prüfgruppe | Verbindliche Nachweise | Primärer Besitzer |
|---|---|---|
| Server-Beta | ctx.user fehlt; ID0; false/missing/null/DB-Fehler; admin false; keine Fachreads/Writes/Uploads/Seeds vor Ablehnung | beta + Featurebesitzer |
| Eigener aktiver Akteur | fremdes aktives Mitglied im selben Haushalt, fremder Haushalt, inaktiv, userId null/mismatch; richtige eigene Zeile; wirkliche Prädikate und Actorlogs | beta + warehouse/garden/activities |
| Persönliche Isolation | A EIN/B AUS im selben Haushalt; Rolle schaltet B nicht frei; Setter nur eigene users-Zeile | beta/core |
| Client-Gate | AUS/unknown/loading/refetch/Fehler/identity-mismatch/Demo mit absichtlich befülltem Altcache: keine neuen Requests/Oberflächen/Automutationen | beta + Features |
| Direktzugriff | Garten und Hash nie bei AUS mounten; aktiver Garten beim Widerruf unmountet; normale Inventarrouten bleiben erreichbar | beta/warehouse/garden |
| Cache-/Callbackwiderruf | tatsächlicher Abort/remove, späte Deferred-Antworten und alte Success/FileReader/Pointer/Blur/Timer/Exportcallbacks; Login/Logout/A-B-A/Haushalts-/Tabwechsel | beta + Features |
| Datenbestand | Setter AUS hat null Delete/Reset/Seed; Wiedereinschalten lädt dieselben vorhandenen IDs; bereits abgeschlossene Serverwrites nicht halb rückgängig | beta + Features |
| Normale Funktionen bei AUS | Inventar/Shopping/Bilanz/Belege/Ausgleiche/Tasks/Proposals/Projekte/Mitglieder/History/App-Open-Erinnerungen bleiben ohne Beta-Gate; auch bei vorübergehend fehlenden neuen Spalten/Tabellen keine neue normale DB-Lesefalle | Main/core/beta/activities/warehouse |
| Lagerrolle | missing/invalid viewer; Operator keine Manageraktion; expliziter einmaliger Erstellerbootstrap, kein Adminbypass; Herabstufung/Targetmember geprüft | warehouse/core |
| Lagerdaten | Altbestand/unknown, normale AUS-Menge, Decimal/Overflow/Parallelbuchung/Transfer/Rollback, Gegenbuchung einmalig, Chargenledger, Inventurscan/Inkrement/Konflikt/Idempotenz/Archivzyklen | warehouse/core |
| Garten | alle 23 API-Gates; Seed/Syncidempotenz; fremde Pflege-/Parent-/Beet-/Pflanzen-ID; Maß-/Status-/Erntedaten/Foto-Payload | garden |
| Beetplan | drei Flächenarten, vier Gegenecken, acht 45°-Stufen/anisotrope Skala, Inlineanker, Verschieben, geplant/gepflanzt, Null-/Nurfläche-/einseitige historische Maße, mobile Pointercleanup | garden |
| Audit/History | neue Ereignisse/-details vor Pagination/total/Neuaktivitätszählung abgrenzen, alte Bilanz-/Beleg-/Abhängigkeiten regulär, Actor/Empfänger/Ziel getrennt, keine Logfehler-Retries erfolgreicher Writes | core/beta/activities/Features |
| Sieben Sprachen | echte JSON-Keys/Interpolation/keine Duplicate Keys/keine englische Gesamtkopie, AR count 0/1/2/3/11/100/RTL, Gardenminimum/Dreh-/BarcodeARIA/Printtitel, Standardpflanzenidentität | resources/garden/activities |
| Testschutz | Clienttests gesammelt, *.integration.test.ts ausgeschlossen, früher Dummy-DB-Schutz, keine reale Verbindung; Ziel-TestDB-Sicherheitsregressionen behalten | resources/core/Main |
| Globale Abnahme | pnpm check, lint:i18n plus Ressourcenprüfung, env -u TEST_DATABASE_URL pnpm test, pnpm build | ausschließlich Main |

Vorhandene Aufgabenrechte-/Vorschlags-, datumstabile Rotations-/Dependency-/Projektvariablen-, Shoppingdetails-/Transfer-, Aktivitätsbesuchs-, Bilanz-/Beleg-/Ausgleichstests bleiben unverändert als Regression. Der Standardlauf darf keine DB-Integrationssuiten aufnehmen. Fehlende Testfälle oder neue Fehler sind zu melden und zu beheben, nicht durch Ausschlüsse oder schwächere Assertions zu verdecken.


## 4. Nachweise und Fortführung

Die vollständigen externen Arbeitsnachweise liegen unter `/home/ubuntu/beta-integration-plan/`: frühe/späte Bereichsberichte, `garden-browser-fix.md`, `warehouse-final-fixes.md`, `migration-applied.md`, `migration-applied-verification.json` sowie `final-{types,tests,i18n,build}.log` und `final-quality-results.json`. Die Browsernachweise liegen unter `/home/ubuntu/beta-browser-{results.json,report.md,check.log}`. Diese Pfade sind lokale technische Nachweise, keine zweite Datenbank oder Produktionsfreigabe.

Die früheren strengen Verbote waren Delegationsgrenzen für Teilagenten. Sie gelten nicht als Nutzerverbote; die sichere SQL-Anwendung, lokale Browserabnahme und der finale Zielcheckpoint waren durch den Originalauftrag autorisiert. Es gibt keine verbliebene unangewandte Integrationsmigration. Eine spätere Veröffentlichung benötigt eine eigene Nutzerentscheidung.
