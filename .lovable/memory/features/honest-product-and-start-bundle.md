---
name: Ehrliches Versprechen, Spielerwerte und Start-Paket
description: Was Landingpage und Spieler-Bildschirme versprechen dürfen, woher Saisonzahlen kommen, und wie das Start-Paket klein bleibt. Regeln, die nicht zurückgebaut werden dürfen.
type: feature
---

## Was FieldIQ verspricht (Landingpage, Texte, Metadaten)
- Die Kamera macht Fotos in Abständen von 15–60 s, kein Video. Deshalb nirgends versprechen: Laufkilometer, Topspeed, Sprints, Videoclips, Highlight-Clips, „Tracking wie die Profis“.
- Keine erfundenen Stimmen/Testimonials, keine Preise oder Probezeiten ohne echte Kasse (es gibt keine Zahlung in der App), kein pauschales „DSGVO-konform“.
- Belegbar und erlaubt: Fotos werden nach der finalen Auswertung gelöscht (`generate-insights` Cleanup), Auswertung per Google Gemini über den Hosting-Anbieter, keine Gesichtserkennung, Einwilligung je Spieler im Kader, Abdeckung je Viertelstunde, Sicherheit je Aussage.
- Einzelwerte aus Fotos (Positionen, Heatmap, geschätzte Laufwerte) nur für Spieler mit `tracking_consent_status = granted` und ohne `match_lineups.excluded_from_tracking` (`analyze-match/consent.ts`). Offen/abgelehnt: für diese Rückennummer wird nichts gespeichert. Team-Werte bleiben.
- Fehlt die 2. Halbzeit, steht sie als „nicht aufgezeichnet“ im Bericht (`h2_missing`, Abdeckungs-Fenster 46.–90. „Nicht aufgezeichnet.“). Nie simulieren oder hochrechnen; alte `h2_simulated`-Werte gehen nicht an die KI.

## Spielerwerte
- Saisonzahlen (Spiele im Kader, Startelf, Tore, Vorlagen, Karten) kommen aus `match_lineups` und `match_events` (`src/lib/player-season.ts`, Hook `use-player-season`). Ereignisse ohne `player_id` zählen nur bei exakt gleichem Namen im eigenen Team (`team = home`).
- Werte aus `player_match_stats` (Strecke, Tempo, Sprints) stammen aus Fotos und erscheinen nur eingeklappt als „grob geschätzt“. Passquote/Zweikämpfe/Note nur, wenn eine Quelle sie wirklich liefert (sonst ausblenden, nie 0 anzeigen).
- Kader/Spieler/Vergleich teilen `PlayerFormDialog` und `PlayerConsentDialog` (`src/components/PlayerDialogs.tsx`) und die Logik in `src/lib/squad.ts`.

## Start-Paket
- Landingpage und `App.tsx` laden weder Supabase noch framer-motion. `ProtectedRoute` lebt im Modul `AuthAppShell` (Layout-Route `ProtectedOutlet`); nicht wieder direkt in `App.tsx` importieren.
- `/player-portal` liegt im Anmelde-Bereich ohne `ProtectedRoute` (Spieler haben keinen Trainer-Verein).
- `vite.config.ts` `manualChunks`: nur `vendor-react` (inkl. `tslib` und CommonJS-Helfer) und `vendor-supabase`. Keine weiteren Gruppen ohne Prüfung: Rollup zieht Abhängigkeiten mit, sonst lädt die Startseite z. B. die Diagramme sofort.
- Übersetzungen: nur benutzte Schlüssel; Englisch lädt nach (`src/lib/i18n-en.ts`). Ein zweites Toast-System gibt es nicht mehr: `use-toast` leitet auf Sonner um.
- `?redirect=` nach dem Login immer durch `safeRedirectPath` (kein `//fremde-seite`).
