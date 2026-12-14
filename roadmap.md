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
