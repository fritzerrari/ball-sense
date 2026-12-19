---
name: Helfer-Kameras (Eltern-Handys)
description: Rollen, Aufnahme-Wächter, Befehls-Warteschlange, Trainer-Übersicht, Zeitschutz und Abdeckung je Viertelstunde. Regeln, die nicht zurückgebaut werden dürfen.
type: feature
---

## Ablauf für Helfer
- Beitritt per 6-stelligem Code (`camera-access` lookup mit `device_id` aus localStorage). Kamera 0 = Trainer, Helfer bekommen 1–3. Mehrere Eltern dürfen denselben Code nutzen; das Handy wird über `status_data.device_id` wiedererkannt.
- Rolle beim Beitritt (`HelperSetup`): `overview` (ganzes Feld, Hauptkamera), `scenes` (Eltern-Kamera, Szenen), `events` (nur Ereignisse tippen, keine Kamera, Phase `events_only`).
- Daten erst nach Freigabe durch den Trainer: `camera-ops` lehnt `upload-frames`, `append-frames`, `log-event`, `delete-event` ohne `transfer_authorized` ab.
- Halbzeit, Stopp vom Trainer und „Ich muss los“ sichern Helfer-Bilder über `append-frames` (Delta). Helfer starten NIE einen eigenen Analyseauftrag während des Spiels.
- Spielminute für Helfer aus `match_state` des Heartbeats (Anpfiff des Spiels), nicht ab Start des Helfer-Handys.

## Warum die Regeln wichtig sind
- `generate-insights` räumt nach einem `final`-Job oder wenn `recording_ended_at` gesetzt ist ALLE Bilder und Kamera-Sitzungen des Spiels ab. Darum:
  - Helfer dürfen keine Endzeiten schreiben (`helperTimingUpdate` füllt nur leere Anfangszeiten).
  - `upload-frames` von Helfern erzeugt vor `recording_ended_at` nur `h1_intermediate`-Jobs.
- Ein später beitretender Helfer darf den Anpfiff nicht überschreiben (nur leere Felder).

## Heartbeat und Befehle
- Heartbeat alle 15 s und bei Phasenwechsel; Vorschaubild höchstens einmal pro Minute. Status in `camera_access_sessions.status_data`: phase, role, device_label, device_id, health {condition}, gaps {count,total_sec,last}, battery, thumbnail(+_at), last_frame_at, left_at.
- Antwort: `commands` (Warteschlange mit Zeitstempeln, jeder Befehl genau einmal), `command` (Einzelwort für ältere Apps), `transfer_authorized`, `match_state` (Zeiten, event_lead_only, Teamnamen).
- Befehle: start, halftime, stop, ping. `broadcast-command` (Trainer) schickt an alle Helfer eines Spiels; Trainer-Start → bereite Helfer starten, Halbzeit → alle filmenden, 2. HZ → Vollbild-Aufforderung, Stopp → sichern und beenden.

## Aufnahme-Wächter (`use-recording-watchdog`)
- Nach Sperren/App-Wechsel, beendetem oder stummem Track, eingefrorenem Bild (20 s Neustart, 60 s lauter Hinweis) oder fehlendem Bild: Kamera neu starten IM SELBEN Video-Element (`restartCamera`), die laufende Bildaufnahme macht weiter. Keine zweite Aufnahme-Strecke.
- Verdeckte Linse (Tasche, Boden, Himmel): Zustand „covered“, Aufnahme gilt als pausiert und läuft automatisch weiter.
- Lücken werden gemessen und nach der Rückkehr als Banner gezeigt (ein Toast im Hintergrund sieht niemand).

## Trainer
- `CameraFleetPanel` auf dem Aufnahme-Bildschirm: Zustand, letztes Bild, letzter Kontakt, Lücken, Akku; Freigeben, Start, Anstupsen; Alarm, wenn eine Helfer-Hauptkamera ausfällt.
- `ViewCheckCard` (Funktion `camera-view-check`): Ist das ganze Feld im Bild? Blockiert nichts.

## Analyse
- `analyze-match/coverage.ts`: jedes KI-Bild wird zu overview/partial/unusable (Rolle als Vorwissen); Laufwege und Spielerwerte nur aus Übersichtsbildern; Ergebnis `coverage` = Abdeckung je Viertelstunde (Bericht: „Was die Kameras gesehen haben“).
- Seitenwechsel: nur Bilder ab `h2_started_at` spiegeln (`side-swap.ts`).
