# Kamera-Upload: produktionsreifer Fix

- [x] Delta-Uploads serialisieren, mit Timeout abbrechen und späte Antworten nach Capture-Wechsel verwerfen
- [x] Cursor erst nach bestätigter Server-Antwort bewegen; Chunknummern über H2 und Fortsetzen fortführen
- [x] Direkt-Upload ohne Full-Vorab-Snapshot, mit geprüften Storage-Fehlern und idempotentem Zeitstempel-Merge
- [x] Gestoppte H1-/H2-/Full-Daten und lokale Backups bis zum bestätigten Erfolg behalten
- [x] Mobil sichtbaren Helfer-Sicherungsstatus und konkrete Fehlerhinweise ergänzen
- [x] Regressionstests, Typecheck und Build ausführen; verbleibende Grenzen berichten

# Serverseitiger Anschlussauftrag

- [x] camera-ops: Full-Pfad, echte Dauer, Retry-Dedupe, Fehler und H1-Jobart korrigieren
- [x] Kameradauer in camera-ops, Frontend-Merge und analyze-match auf MAX umstellen
- [x] live_partial auf sechs neue Chunks mit Parallelität 3 und echter Zeitspanne begrenzen
- [x] Live-Ergebnisse von aggregierten Gesamtwerten trennen; Abschlussanalyse unverändert lassen
- [x] Edge-/Frontend-Regressionstests, Typecheck und Build ausführen
- [x] Geprüfte Edge Functions deployen, ohne das Frontend zu veröffentlichen

# Mehrkamera-/Halbzeit-Integrationsfix

- [x] Beide globalen Writer speichern sortierte cams deckungsgleich mit Frames und Zeitstempeln
- [x] Reale Storage-Ladefunktion, Legacy, Retry und kameratreues Subsampling testen
- [x] H1-Phase und h1_intermediate schließen simulierte H2 aus
- [x] 19 Deno- und 17 Frontend-Tests sowie vollständige Deno-Typechecks bestehen
- [x] Automatische Buildprüfung grün; camera-ops und analyze-match deployed und Validierungsantworten live geprüft
- [ ] Separater Produktionsbuild: manuelles Starten ist in dieser Umgebung untersagt; automatische Prüfung meldet nur „build OK“

Prüfumfang: CameraTrackingPage delegiert den globalen Merge an camera-upload;
camera-ops delegiert an frame-storage. Beide Writer sowie der reale
loadFramesFromStorage-Pfad und die Auswahl sind getestet. Burst-Erkennung,
Provenienz-Stempel und Telemetrie in analyze-match wurden gelesen;
CameraCoverageMap verwendet camera_index, AdminTrackingQuality liest
Telemetrie und generate-insights verarbeitet ausschließlich vorhandene
h2_simulated-Ergebnisse. Keine nachträgliche Änderung abgeschlossener Daten,
keine Schema-/Rechteänderung, kein Frontend-Publish. Kein realer Zwei-Handy-
oder vollständiger Live-KI-Test: Storage wird in den Integrationsregressionen
lokal nachgebildet.

# Burstbewusstes Sampling

- [x] 360-Frame-Regression reproduzieren; synchronisierte Paare statt unabhängiger Kameraquoten auswählen
- [x] Anfang/Ende, 3/4-Kamera-Fairness, gemischte und Legacy-/Single-Fälle testen
- [x] 29 Edge-Tests, 17 Frontend-Tests und vollständiger analyze-match-Deno-Typecheck bestanden
- [x] Nur analyze-match deployed; erwartete Live-Validierungsantwort 400 geprüft, kein Frontend-Publish

Sampling-Prüfumfang: Der einzige produktive Aufrufer in analyze-match führt
die pure Auswahl vor detectSyncBursts aus. Prompt, Kamerastempel und Telemetrie
verwenden dieselbe selectedMeta-Liste (Code gelesen); Auswahl und Burst-Erkennung
sind gemeinsam getestet. 360 Frames → 20 Bilder, zehn Paare, Zeitspanne
0–5.370.000 ms; Kameraanteile bei 2/3/4 Kameras: 10/10, 7/6/7, 5/5/5/5.
Live geprüft wurde nur die sichere Eingabevalidierung, keine echte KI-Analyse
oder Zwei-Handy-Aufnahme. Bestehende abgeschlossene Daten bleiben unverändert.

# Onboarding- und Tracking-Härtung

- [x] Vereinsanlage und Profilverknüpfung atomar sowie bei Wiederholung idempotent machen
- [x] Helfer-Wiederherstellung über camera-ops bestätigen lassen; lokale Bilder bei Fehlern behalten
- [x] Wake Lock nach App-Wechsel erneut anfordern und verspätete Antworten nach Stopp verwerfen
- [x] 21 gezielte Regressionstests, vollständiger Lauf mit 22 Tests und automatische Buildprüfung bestanden
- [x] Vereinsanlage, Überspringen und anonyme Helfer-Wiederherstellung mit echten Testkonten verifiziert
- [x] Zusätzlich gefundene Klickblockade über dem Wiederherstellungshinweis behoben und erneut live getestet

# Schutz bei langen Kameraaufnahmen

- [x] Dunkelmodus nach 60 Sekunden mit sichtbarem Sicherungsstatus und Rückkehr zur Vorschau
- [x] Kameralast durch 15 fps bei unveränderter Zielauflösung senken
- [x] Unterbrochene Sicherungen beim Wiederöffnen automatisch versuchen; Fehler behalten
- [x] 27 Tests bestanden, neue Dateien lint-geprüft, automatischer Build grün; mobiler/Desktop-Browser mit Testkamera und nachgebildeter Uploadbestätigung geprüft; keine Temperaturgarantie und kein Frontend-Publish

Physische Temperatur-/90-Minuten-Abnahme steht aus. Der Dunkelmodus regelt nicht die Hardwarehelligkeit; Wirkung hängt vom Display ab. Live-Cloud-Rettung wurde in diesem Auftrag nicht erneut getestet.

# Abschlussarbeiten und optischer Feinschliff

- [x] Elternbenachrichtigung nur noch mit internem Prüfschlüssel; Auslöser nutzt die vorhandene Sendefunktion
- [x] Vereinsimport antwortet ohne Anmeldung mit 401 statt 400
- [x] Unsichere Bibliotheken aktualisiert (129 Tests grün); vier Hinweise zur Navigationsbibliothek bleiben, weil nur ein großer Versionssprung sie behebt
- [x] Feinschliff Schritt 1: Startübersicht nach Login – doppelte Begrüßung entfernt, kompakte Schritt-Liste mit echtem Stand, Verknüpfung direkt von der Startseite (als Testnutzer am Rechner und Handy geprüft; nur der leere Erstzustand, nicht mit echten Spieldaten)
- [x] Feinschliff Schritt 2: Spielbericht – sechs Reiter (Bericht, Taktik, Spieler, Gegner, Training, Presse), alle Abschnitte im Matchday-Stil, Gegner-Reiter stürzte mit KI-Hinweisen als Liste ab (behoben), Spielbericht-Pressetext war bei beendeten Spielen gesperrt (behoben), Spielerkarten nur mit Einwilligung und ohne Namen an die KI, Pressetexte ohne Notizen, Laufwerte und Noten (mit Testdaten am Handy geprüft, nicht mit echten Spielen)
- [ ] Feinschliff Schritt 3: Aufnahme am Spielfeldrand
- [ ] Feinschliff Schritt 4: öffentliche Startseite
- [ ] Physischer 90-Minuten-Handytest und kompletter Spieltagsdurchlauf (nur mit echten Geräten möglich)

# Ereignis-Erfassung und Statistik-Platz

- [x] Ausgangskorb: Tippen gilt sofort, wartet im Funkloch, übersteht Neuladen, sendet genau einmal
- [x] Gleiche Regeln für Trainer und Helfer; Doppelmeldungen mehrerer Handys zusammenführen, fehlende Spieler ergänzen
- [x] Statistik-Platz: neun Tasten, Torschütze/Karte nachtragen, Wechsel raus/rein, Liste aller Geräte, Bestätigen
- [x] Spracheingabe speichert Spieler und nutzt die Spieluhr des Trainers; Einwechselspieler zählen in der Saison
- [x] camera-ops und voice-event-parse deployt (Stand 53ec200)
- [ ] Durchlauf mit zwei echten Handys
- [ ] Pfiff-Erkennung bei einem echten Spiel testen (nur auf dem Handy, ohne Tonspeicherung)

# Überarbeitung Design und Bedienung (Dezember 2026)

- [x] Aufstellung „Wer ist dabei?“ (die App speicherte bisher keine Aufstellungen)
- [x] Spieltag in 3 Schritten, Ergebnisbild zum Teilen, Stadiontafel-Design, Spielbericht aufgeräumt
- [x] „Neu auswerten“ ohne Fotos bricht mit Hinweis ab, der Spielstatus bleibt erhalten
- [x] Geprüft mit Testdaten im Browser (Handy und Desktop), nicht mit echtem Konto oder echten Geräten
- [x] Speicherrechte gehärtet (war bereits aktiv, am 24.12. erneut abgefragt; veraltete SQL-Datei entfernt)
- [x] Kamera-Code: nach 5 falschen Codes 15 Minuten Sperre je Anschluss (live geprüft: 5 × 404, dann 429; vorgetäuschte Adressen wirkungslos)
- [x] Elternabo-Anmeldung über geprüfte Server-Funktion: nur Spieler des eigenen Vereins, E-Mail geprüft (in zurückgerollter Datenbank-Probe und ohne Login geprüft, nicht per Klick im Formular)
- [ ] Highlight-Clips prüfen (vermutlich nach etwa 30 s Aufnahme nicht abspielbar)
