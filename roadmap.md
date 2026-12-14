# Kamera-Upload: produktionsreifer Fix

- [x] Delta-Uploads serialisieren, mit Timeout abbrechen und späte Antworten nach Capture-Wechsel verwerfen
- [x] Cursor erst nach bestätigter Server-Antwort bewegen; Chunknummern über H2 und Fortsetzen fortführen
- [x] Direkt-Upload ohne Full-Vorab-Snapshot, mit geprüften Storage-Fehlern und idempotentem Zeitstempel-Merge
- [x] Gestoppte H1-/H2-/Full-Daten und lokale Backups bis zum bestätigten Erfolg behalten
- [x] Mobil sichtbaren Helfer-Sicherungsstatus und konkrete Fehlerhinweise ergänzen
- [x] Regressionstests, Typecheck und Build ausführen; verbleibende Grenzen berichten
