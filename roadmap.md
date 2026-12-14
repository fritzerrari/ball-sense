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
