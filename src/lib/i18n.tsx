import { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from "react";

export type Language = "de" | "en";

type TranslationDict = Record<string, string>;

const de: TranslationDict = {
  // Nav
  "nav.dashboard": "Dashboard",
  "nav.matches": "Spiele",
  "nav.squad": "Kader",
  "nav.fields": "Plätze",
  "nav.assistant": "KI Assistent",
  "nav.matchPrep": "Spielvorbereitung",
  "nav.settings": "Einstellungen",
  "nav.admin": "Admin",
  "nav.signout": "Abmelden",
  "nav.trends": "Trends",
  "nav.more": "Mehr",
  "nav.core": "Kernbereich",
  "nav.manage": "Verwaltung",
  "nav.install": "Installation",
  "nav.tracking": "Aufnahme",

  // Dashboard extra
  "dashboard.analyzed": "Analysiert",
  "dashboard.inAnalysis": "In Analyse",
  "dashboard.players": "Spieler",
  "dashboard.newMatch": "Neues Spiel",
  "dashboard.recentMatches": "Letzte Spiele",
  "dashboard.showAll": "Alle anzeigen",
  "dashboard.trainingRecs": "Trainingsempfehlungen",

  // Common
  "common.save": "Speichern",
  "common.cancel": "Abbrechen",
  "common.confirm": "Bestätigen",
  "common.delete": "Löschen",
  "common.edit": "Bearbeiten",
  "common.add": "Hinzufügen",
  "common.back": "Zurück",
  "common.next": "Weiter",
  "common.search": "Suchen",
  "common.filter": "Filter",
  "common.all": "Alle",
  "common.none": "Keine",
  "common.loading": "Laden...",
  "common.error": "Fehler",
  "common.success": "Erfolgreich",
  "common.name": "Name",
  "common.status": "Status",
  "common.date": "Datum",
  "common.actions": "Aktionen",
  "common.details": "Details",
  "common.close": "Schließen",
  "common.active": "Aktiv",
  "common.inactive": "Inaktiv",
  "common.install": "Installieren",
  "common.upgrade": "Upgraden",
  "common.copy": "Kopieren",
  "common.download": "Download",
  "common.share": "Teilen",
  "common.home": "Heim",
  "common.away": "Auswärts",

  // Dashboard
  "dashboard.title": "Dashboard",
  "dashboard.welcome": "Willkommen, {name}",
  "dashboard.welcomeDefault": "Willkommen bei FieldIQ",
  "dashboard.readyFirst": "Bereit für das erste Tracking?",
  "dashboard.startIn3Steps": "Starte in 3 einfachen Schritten.",
  "dashboard.calibrateField": "Platz kalibrieren",
  "dashboard.addSquad": "Kader anlegen",
  "dashboard.startMatch": "Spiel starten",
  "dashboard.done": "Erledigt",
  "dashboard.setup": "Einrichten",
  "dashboard.matchesTracked": "Spiele getrackt",
  "dashboard.totalKm": "Gesamt-km",
  "dashboard.topSpeed": "Top Speed",
  "dashboard.activePlayers": "Aktive Spieler",
  "dashboard.lastMatch": "Letztes Spiel",
  "dashboard.nextMatch": "Nächstes Spiel",
  "dashboard.noMatches": "Noch kein Spiel getrackt",
  "dashboard.createFirst": "Erstes Spiel anlegen",
  "dashboard.topRunner": "Meist gelaufener Spieler",
  "dashboard.unknown": "Unbekannt",
  "dashboard.tbd": "Noch offen",
  "dashboard.report": "Report",
  "dashboard.seasonTrend": "Saisonverlauf",
  "dashboard.distance": "Laufdistanz (km)",
  "dashboard.topSpeedChart": "Top Speed (km/h)",
  "dashboard.possession": "Ballbesitz (%)",
  "dashboard.setupTitle": "Einrichtung",
  "dashboard.setupDone": "{count}/{total} erledigt",
  "dashboard.clubCreated": "Verein erstellt",
  "dashboard.addPlayers": "Spieler hinzufügen",
  "dashboard.addField": "Spielfeld anlegen",

  // PWA
  "pwa.install": "FieldIQ installieren",
  "pwa.desc": "Für den schnellsten Zugang zum Homescreen hinzufügen.",

  // Matches
  "matches.title": "Spiele",
  "matches.new": "Neues Spiel",
  "matches.noMatches": "Noch keine Spiele angelegt",
  "matches.noMatchesFilter": "Keine Spiele mit diesem Status.",
  "matches.createFirst": "Lege dein erstes Spiel an.",
  "matches.firstMatch": "Erstes Spiel anlegen",
  "matches.matchup": "Paarung",
  "matches.field": "Platz",
  "matches.action": "Aktion",
  "matches.allStatus": "Alle Status",
  "matches.setup": "Einrichtung",
  "matches.live": "Live",
  "matches.processing": "Verarbeitung",
  "matches.completed": "Abgeschlossen",
  "matches.dateSort": "Datum",

  // New Match
  "newMatch.title": "Neues Spiel",
  "newMatch.details": "Details",
  "newMatch.homeLineup": "Heim-Aufstellung",
  "newMatch.awayLineup": "Gast-Aufstellung",
  "newMatch.cameras": "Kameras",
  "newMatch.matchDetails": "Spiel-Details",
  "newMatch.kickoff": "Anstoß",
  "newMatch.fieldRequired": "Platz *",
  "newMatch.noField": "Kein Platz verfügbar",
  "newMatch.createField": "Bitte lege zuerst einen Platz an.",
  "newMatch.homeTeam": "Heim",
  "newMatch.opponent": "Gegner",
  "newMatch.enterClub": "Vereinsname eingeben...",
  "newMatch.formationHome": "Formation Heim",
  "newMatch.formationAway": "Formation Gast",
  "newMatch.lineupHome": "Aufstellung Heim",
  "newMatch.starters": "Startelf",
  "newMatch.bench": "Bank",
  "newMatch.max11": "Maximal 11 Startspieler",
  "newMatch.max7": "Maximal 7 Auswechselspieler",
  "newMatch.addSquadFirst": "Lege zuerst Spieler im Kader an.",
  "newMatch.start": "Start",
  "newMatch.lineupAway": "Aufstellung Gast",
  "newMatch.min11": "Mindestens 11 Spieler eingeben.",
  "newMatch.addPlayer": "+ Weiteren Spieler",
  "newMatch.cameraSetup": "Kamera-Setup",
  "newMatch.cameraCount": "Anzahl Kameras",
  "newMatch.cameraRec": "Empfehlung: 3 Kameras für vollständige Abdeckung des gesamten Spielfelds.",
  "newMatch.trackingLinks": "Tracking-Links (nach dem Erstellen aktiv):",
  "newMatch.selectField": "Bitte wähle einen Platz",
  "newMatch.create": "Spiel erstellen",
  "newMatch.player": "Spieler",

  // Players
  "players.title": "Kader",
  "players.subtitle": "Verwalte deine Spieler und den Kader.",
  "players.add": "Spieler hinzufügen",
  "players.search": "Spieler suchen...",
  "players.allStatus": "Alle Status",
  "players.allPositions": "Alle Positionen",
  "players.byName": "Nach Name",
  "players.byNumber": "Nach Nummer",
  "players.noPlayers": "Noch keine Spieler im Kader",
  "players.noResults": "Kein Spieler gefunden.",
  "players.addFirst": "Füge deinen ersten Spieler hinzu.",
  "players.editPlayer": "Spieler bearbeiten",
  "players.addPlayer": "Spieler hinzufügen",
  "players.position": "Position",
  "players.number": "Nummer",
  "players.deactivate": "Deaktivieren",
  "players.activate": "Aktivieren",
  "players.deleteTitle": "Spieler löschen",
  "players.deleteDesc": "Möchtest du diesen Spieler wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.",

  // Player Profile
  "playerProfile.backToSquad": "Zurück zum Kader",
  "playerProfile.noPosition": "Keine Position",
  "playerProfile.seasonOverview": "Saisonübersicht",
  "playerProfile.games": "Spiele",
  "playerProfile.avgKm": "Ø km/Spiel",
  "playerProfile.totalSprints": "Gesamt-Sprints",
  "playerProfile.recentGames": "Letzte Spiele",
  "playerProfile.avgHeatmap": "Durchschnitts-Heatmap",
  "playerProfile.statsAfterTracking": "Statistiken werden nach dem ersten Tracking sichtbar.",
  "playerProfile.heatmapAfterTracking": "Heatmap wird nach dem ersten Tracking verfügbar.",
  "playerProfile.notFound": "Spieler nicht gefunden",

  // Fields
  "fields.title": "Plätze",
  "fields.subtitle": "Verwalte deine Spielfelder und Kalibrierungen.",
  "fields.add": "Platz hinzufügen",
  "fields.noFields": "Noch keine Plätze angelegt",
  "fields.addFirst": "Füge deinen ersten Platz hinzu und kalibriere ihn.",
  "fields.calibrated": "Kalibriert",
  "fields.notCalibrated": "Nicht kalibriert",
  "fields.calibrate": "Kalibrieren",
  "fields.editField": "Platz bearbeiten",
  "fields.addField": "Platz hinzufügen",
  "fields.width": "Breite (m)",
  "fields.length": "Länge (m)",
  "fields.deleteTitle": "Platz löschen",
  "fields.deleteDesc": "Möchtest du diesen Platz wirklich löschen? Kalibrierungsdaten gehen verloren.",

  // Settings
  "settings.title": "Einstellungen",
  "settings.clubData": "Vereinsdaten",
  "settings.clubName": "Vereinsname *",
  "settings.city": "Stadt",
  "settings.league": "Liga",
  "settings.logo": "Vereinslogo",
  "settings.saveError": "Fehler beim Speichern",
  "settings.saved": "Vereinsdaten gespeichert",
  "settings.planBilling": "Plan & Abrechnung",
  "settings.freeTrialPhase": "Kostenlose Testphase",
  "settings.perMonth": "/Monat",
  "settings.current": "Aktuell",
  "settings.matchesThisMonth": "Spiele diesen Monat",
  "settings.currentPlan": "Aktueller Plan",
  "settings.unlimited": "Unbegrenzt",
  "settings.matchesPerMonth": "Spiele/Mo",

  // Match Report
  "matchReport.backToMatches": "Zurück zu Spiele",
  "matchReport.notFound": "Spiel nicht gefunden",
  "matchReport.overview": "Übersicht",
  "matchReport.comparison": "Vergleich",
  "matchReport.aiReport": "KI-Bericht",
  "matchReport.trackingLinks": "Tracking-Links:",
  "matchReport.linkCopied": "Link kopiert!",
  "matchReport.avgPerPlayer": "Ø km/Spieler",
  "matchReport.total": "Gesamt",
  "matchReport.topSpeed": "Topspeed",
  "matchReport.ballPossession": "Ballbesitz",
  "matchReport.noStats": "Statistiken werden nach dem Tracking verfügbar.",
  "matchReport.noPlayerStats": "Noch keine Spielerstatistiken verfügbar.",
  "matchReport.comparisonAfterTracking": "Vergleichs-Charts werden nach dem ersten Tracking verfügbar.",
  "matchReport.avgSpeed": "Ø Geschwindigkeit",
  "matchReport.sprintDistance": "Sprint-Distanz",
  "matchReport.teamHeatmapHome": "Team-Heatmap Heim",
  "matchReport.teamHeatmapAway": "Team-Heatmap Auswärts",
  "matchReport.distance": "Distanz",

  // AI Report Generator
  "report.title": "KI-Bericht generieren",
  "report.subtitle": "Erstelle automatisch einen Vor- oder Spielbericht mit KI-Analyse. Max. 5 Berichte pro Tag.",
  "report.type": "Typ",
  "report.prematch": "Vorbericht",
  "report.matchReport": "Spielbericht",
  "report.length": "Länge",
  "report.short": "Kurz",
  "report.medium": "Mittel",
  "report.long": "Ausführlich",
  "report.style": "Stil",
  "report.analytical": "Analytisch",
  "report.journalistic": "Journalistisch",
  "report.coaching": "Trainer-Stil",
  "report.generate": "Bericht generieren",
  "report.cancel": "Abbrechen",
  "report.copied": "Bericht kopiert!",
  "report.downloadStarted": "Download gestartet",
  "report.error": "Fehler bei der Berichtsgenerierung",
  "report.connectionError": "Verbindungsfehler",

  // Tracking
  "tracking.aiLoading": "KI wird geladen...",
  "tracking.aiLoadingDesc": "Einmalig ~20 MB. Danach offline verfügbar.",
  "tracking.startCamera": "Kamera starten",
  "tracking.allowCamera": "Bitte erlaube den Kamerazugriff.",
  "tracking.activateCamera": "Kamera aktivieren",
  "tracking.fieldCalibrated": "Platz ist kalibriert",
  "tracking.fieldNotCalibrated": "Platz nicht kalibriert",
  "tracking.calibrateFirst": "Bitte kalibriere den Platz zuerst für genaue Tracking-Daten.",
  "tracking.calibrateNow": "Jetzt kalibrieren",
  "tracking.useAndStart": "Verwenden & Starten",
  "tracking.reCalibrate": "Neu kalibrieren",
  "tracking.startAnyway": "Trotzdem starten",
  "tracking.half": "Halbzeit",
  "tracking.running": "Läuft",
  "tracking.paused": "Pausiert",
  "tracking.detected": "erkannt",
  "tracking.good": "Gut",
  "tracking.medium": "Mittel",
  "tracking.poor": "Schlecht",
  "tracking.continue": "WEITER",
  "tracking.pause": "PAUSE",
  "tracking.halftime": "HALBZEIT",
  "tracking.substitution": "WECHSEL",
  "tracking.end": "ENDE",
  "tracking.halftimePause": "Halbzeitpause",
  "tracking.uploadFirstHalf": "Lade die Daten der 1. Halbzeit jetzt hoch für eine erste Analyse.",
  "tracking.uploadHalf1": "1. HZ hochladen",
  "tracking.uploading": "Wird hochgeladen...",
  "tracking.start2ndHalf": "2. HZ starten",
  "tracking.skipUpload": "Überspringen — nach dem Spiel alles hochladen",
  "tracking.half1Uploaded": "1. Halbzeit hochgeladen! Starte die 2. Halbzeit wenn es losgeht.",
  "tracking.matchEnded": "Spiel beendet",
  "tracking.frames": "Frames",
  "tracking.playersDetected": "Spieler erkannt",
  "tracking.assignPlayers": "Spieler zuordnen",
  "tracking.notAssigned": "Nicht zugeordnet",
  "tracking.uploadComplete": "Upload abgeschlossen",
  "tracking.dataProcessing": "Die Daten werden jetzt verarbeitet.",
  "tracking.uploadSuccess": "Tracking-Daten erfolgreich hochgeladen!",
  "tracking.uploadFailed": "Upload fehlgeschlagen — Daten lokal gespeichert",
  "tracking.uploadAndReport": "Hochladen & Report erstellen",
  "tracking.toMatchReport": "Zum Match-Report",
  "tracking.substitutionTitle": "Auswechslung",
  "tracking.minute": "Minute",
  "tracking.playerOut": "Spieler raus",
  "tracking.playerIn": "Spieler rein",
  "tracking.select": "Wählen...",
  "tracking.modelFailed": "Modell konnte nicht geladen werden",
  "tracking.cameraUnavailable": "Kamera nicht verfügbar",
  "tracking.halftimeToast": "Halbzeit! Du kannst jetzt die erste Hälfte hochladen.",

  // Assistant
  "assistant.title": "KI Co-Trainer",
  "assistant.addon": "Add-on · €79/Mo",
  "assistant.analyzeLastMatch": "Letztes Spiel analysieren",
  "assistant.recommendLineup": "Aufstellung empfehlen",
  "assistant.tacticalTip": "Taktische Empfehlung",
  "assistant.squadStrengths": "Kaderstärken",
  "assistant.yourCoTrainer": "Dein KI Co-Trainer",
  "assistant.coTrainerDesc": "Analysiere Spiele, erhalte Aufstellungsempfehlungen. Wähle rechts Spieler aus, um Laufwege und Statistiken zu sehen.",
  "assistant.liveDetected": "Live-Spiel erkannt: vs {name}",
  "assistant.activateLive": "Aktiviere den Live-Modus oben für automatische taktische Hinweise alle 60 Sekunden.",
  "assistant.askCoTrainer": "Frage deinen Co-Trainer...",
  "assistant.pitch": "Spielfeld",
  "assistant.trails": "Laufwege",
  "assistant.heatmap": "Heatmap",
  "assistant.activeCount": "aktiv",
  "assistant.matchPhase": "Spielphase",
  "assistant.total": "Gesamt",
  "assistant.firstHalf": "1. HZ",
  "assistant.secondHalf": "2. HZ",
  "assistant.last15": "Letzte 15'",
  "assistant.liveMode": "Live-Modus",
  "assistant.noLiveMatch": "Kein laufendes Spiel gefunden. Starte zuerst ein Spiel mit Status \"live\".",

  // Onboarding
  "onboarding.club": "Verein",
  "onboarding.squad": "Kader",
  "onboarding.field": "Spielfeld",
  "onboarding.installApp": "App installieren",
  "onboarding.done": "Fertig",
  "onboarding.step": "Schritt {current} von {total}",
  "onboarding.confirmClub": "Vereinsdaten bestätigen",
  "onboarding.confirmClubDesc": "Ergänze optional Stadt, Liga und dein Vereinslogo.",
  "onboarding.logoOptional": "Vereinslogo / Teamfoto",
  "onboarding.optional": "(optional)",
  "onboarding.uploadLogo": "Logo oder Foto hochladen",
  "onboarding.maxSize": "JPG, PNG – max. 5 MB",
  "onboarding.clubName": "Vereinsname",
  "onboarding.cityLabel": "Stadt",
  "onboarding.leagueLabel": "Liga / Spielklasse",
  "onboarding.createSquad": "Kader anlegen",
  "onboarding.addLater": "Füge deine Spieler hinzu. Du kannst später jederzeit weitere ergänzen.",
  "onboarding.addMore": "Weiteren Spieler hinzufügen",
  "onboarding.createField": "Spielfeld erstellen",
  "onboarding.fieldDesc": "Erstelle dein Spielfeld. Standard-Maße sind vorausgefüllt.",
  "onboarding.fieldName": "Feldname",
  "onboarding.installTitle": "App installieren",
  "onboarding.installDesc": "Installiere FieldIQ auf deinem Homescreen für den schnellsten Zugang.",
  "onboarding.installNow": "Jetzt installieren",
  "onboarding.iosTip": "Tippe auf das Teilen-Symbol (□↑) und wähle \"Zum Home-Bildschirm\".",
  "onboarding.androidTip": "Tippe auf das Menü (⋮) und wähle \"App installieren\" oder \"Zum Startbildschirm hinzufügen\".",
  "onboarding.skipStep": "Du kannst diesen Schritt auch später nachholen.",
  "onboarding.allDone": "Alles eingerichtet!",
  "onboarding.readyMsg": "{name} ist bereit für das erste Tracking. Erstelle jetzt dein erstes Spiel oder erkunde das Dashboard.",
  "onboarding.clubSetup": "Verein eingerichtet",
  "onboarding.inclLogo": "inkl. Logo",
  "onboarding.playersAdded": "{count} Spieler hinzugefügt",
  "onboarding.fieldCreated": "Spielfeld erstellt",
  "onboarding.firstMatch": "Erstes Spiel anlegen",
  "onboarding.toDashboard": "Zum Dashboard",
  "onboarding.skipSetup": "Einrichtung überspringen →",
  "onboarding.saveError": "Fehler beim Speichern. Bitte versuche es erneut.",
  "onboarding.imgError": "Bitte wähle eine Bilddatei aus.",
  "onboarding.maxFileSize": "Maximale Dateigröße: 5 MB",
  "onboarding.logoUploadFailed": "Logo-Upload fehlgeschlagen.",

  // Login
  "login.back": "Zurück",
  "login.welcomeBack": "Willkommen zurück",
  "login.createAccount": "Konto erstellen",
  "login.signInDesc": "Melde dich an, um fortzufahren.",
  "login.signUpDesc": "Starte jetzt mit FieldIQ.",
  "login.clubName": "Vereinsname",
  "login.email": "E-Mail",
  "login.password": "Passwort",
  "login.signIn": "Anmelden",
  "login.signUp": "Konto erstellen",
  "login.noAccount": "Noch kein Konto?",
  "login.hasAccount": "Schon ein Konto?",
  "login.register": "Jetzt registrieren",
  "login.loginLink": "Anmelden",
  "login.tosAccept": "Ich akzeptiere die",
  "login.tos": "AGB",
  "login.and": "und die",
  "login.privacy": "Datenschutzrichtlinie",
  "login.fillFields": "Bitte E-Mail und Passwort eingeben.",
  "login.fillClub": "Bitte Vereinsnamen eingeben.",
  "login.pwMin6": "Passwort muss mindestens 6 Zeichen lang sein.",
  "login.acceptTos": "Bitte akzeptiere die AGB und Datenschutzrichtlinie.",
  "login.tooManyAttempts": "Zu viele Versuche. Bitte warte {secs} Sekunden.",
  "login.locked": "Zu viele fehlgeschlagene Versuche. 60 Sekunden Sperre.",
  "login.invalidCredentials": "Ungültige E-Mail oder Passwort.",
  "login.confirmEmail": "Bitte bestätige zuerst deine E-Mail-Adresse.",
  "login.signedIn": "Erfolgreich angemeldet!",
  "login.accountCreated": "Konto erstellt! Willkommen bei FieldIQ.",
  "login.registrationSuccess": "Registrierung erfolgreich! Bitte bestätige deine E-Mail-Adresse.",
  "login.registrationFailed": "Registrierung fehlgeschlagen.",
  "login.unexpectedError": "Ein unerwarteter Fehler ist aufgetreten.",
  "login.pwVeryWeak": "Sehr schwach",
  "login.pwWeak": "Schwach",
  "login.pwMedium": "Mittel",
  "login.pwStrong": "Stark",
  "login.pwVeryStrong": "Sehr stark",
  "login.tryFree": "Kostenlos testen",

  // Landing Page
  "landing.howItWorks": "So funktioniert's",
  "landing.features": "Features",
  "landing.pricing": "Preise",
  "landing.faq": "FAQ",
  "landing.installation": "Installation",
  "landing.signIn": "Anmelden",
  "landing.tryFree": "Kostenlos testen",
  "landing.betaTag": "Jetzt in der Beta",
  "landing.heroTitle": "KI-Spielanalyse für",
  "landing.heroHighlight": "alle Ligen",
  "landing.heroTitle2": "KI-Spielanalyse —",
  "landing.heroHighlight2": "mit nur 1 Smartphone",
  "landing.heroLine1": "KI-Spielanalyse",
  "landing.heroLine2": "mit nur 1 Smartphone",
  "landing.heroDesc2": "Automatisch taktische Insights, Spielzug-Replay und Coaching-Reports nach jedem Spiel. Kein Equipment nötig.",
  "landing.startFreeTrial": "Kostenlos starten",
  "landing.seeDemo": "Demo ansehen",
  "landing.heroDesc": "1 Smartphone filmt. KI analysiert. Taktische Insights in Minuten.",
  "landing.installGuide": "Installationsanleitung",
  "landing.smartphonesEnough": "Smartphone genügt",
  "landing.toReport": "zum fertigen Report",
  "landing.hardwareCost": "Hardware-Investition",
  "landing.keyNumberSmartphones": "Kein Stativ, keine Sensoren, kein Extra-Equipment",
  "landing.keyNumberReport": "KI analysiert automatisch nach dem Spiel",
  "landing.keyNumberHardware": "Null Investitionskosten",
  "landing.analyticsTitle": "KI-Analyse auf einen Blick",
  "landing.analyticsDesc": "Gefahrenzonen, Spielkontrolle und taktische Muster — automatisch nach jedem Spiel.",
  "landing.playerHeatmap": "Gefahrenzonen",
  "landing.lowActivity": "Stabil",
  "landing.highActivity": "Gefährdet",
  "landing.movementData": "KI-Erkenntnisse",
  "landing.sprints": "Muster",
  "landing.distance": "Spielkontrolle",
  "landing.sprintDistance": "Angriffsseite",
  "landing.avgSpeed": "Coaching-Tipp",
  "landing.positionTracking": "Spielzug-Replay",
  "landing.firstHalf": "1. Halbzeit",
  "landing.secondHalf": "2. Halbzeit",
  "landing.accuracy": "Confidence",
  "landing.feat4Title": "DSGVO-konform",
  "landing.feat4Desc": "Einwilligung pro Spieler. Videos bleiben auf dem Gerät. 100% Datenschutz.",
  "landing.feat5Title": "Für jedes Team",
  "landing.feat5Desc": "Von der Kreisliga bis zur Regionalliga. Für alle Altersklassen und Ligen geeignet.",
  "landing.feat6Title": "Sofort einsatzbereit",
  "landing.feat6Desc": "Kein Setup, keine Schulung. In 2 Minuten startklar.",
  "landing.feat7Title": "KI-Berichte in 3 Stilen",
  "landing.feat7Desc": "Vorbericht, Halbzeit, Spielbericht — als analytischer Report, Social-Media-Post oder Zeitungsartikel.",
  "landing.feat8Title": "KI-Trainingsplan",
  "landing.feat8Desc": "Automatische Trainingsempfehlungen basierend auf KI-Analyse, Stärken und Schwächen.",
  "landing.feat9Title": "Export & Teilen",
  "landing.feat9Desc": "PDF, E-Mail, WhatsApp, X — Berichte und Analysen sofort exportieren und teilen.",
  "landing.trustDsgvo": "DSGVO-konform — keine Gesichtserkennung",
  "landing.trustClubs": "Läuft auf jedem modernen Smartphone",
  "landing.trustLeagues": "Report in ~2 Minuten nach Abpfiff",
  "landing.howItWorksTitle": "So funktioniert's",
  "landing.howItWorksDesc": "In 3 einfachen Schritten zur KI-Spielanalyse.",
  "landing.step1Title": "Aufstellen & Code eingeben",
  "landing.step1Desc": "Smartphone aufstellen, 6-stelligen Code eingeben, Aufnahme starten. 1–3 Kameras für beste Abdeckung.",
  "landing.step2Title": "KI analysiert automatisch",
  "landing.step2Desc": "Gemini Vision erkennt Formationen, Spielzüge und Gefahrenzonen — Spieler werden automatisch erkannt.",
  "landing.step3Title": "Coaching-Report",
  "landing.step3Desc": "Fertige Insights, Trainingsplan und Spielzug-Replay direkt im Browser. Kein manueller Aufwand.",
  "landing.ctaTitle": "Jetzt 30 Tage kostenlos testen",
  "landing.ctaDesc": "Keine Kreditkarte nötig. Starte sofort mit deinem Team.",
  "landing.ctaBtn": "Kostenlos starten",
  "landing.featuresTitle": "So einfach wie noch nie",
  "landing.featuresDesc": "KI-Spielanalyse ohne teure Hardware oder komplizierte Software.",
  "landing.feat1Title": "1 Smartphone genügt",
  "landing.feat1Desc": "Handy aufstellen, filmen, KI analysiert. Keine App, keine Hardware-Kosten.",
  "landing.feat2Title": "KI-Taktikanalyse",
  "landing.feat2Desc": "Gemini Vision erkennt Formationen, Spielphasen und taktische Muster aus dem Video.",
  "landing.feat3Title": "Coaching-Report in Minuten",
  "landing.feat3Desc": "Taktische Insights, Gefahrenzonen, Spielzug-Replay und Trainingsplan — sofort nach dem Spiel.",
  "landing.testimonialsTitle": "Das sagen unsere Nutzer",
  "landing.pricingTitle": "Transparente Preise",
  "landing.pricingDesc": "Alle Pläne 30 Tage kostenlos testen",
  "landing.popular": "Beliebt",
  "landing.startNow": "Jetzt starten",
  "landing.comparisonTitle": "FieldIQ vs. Alternativen",
  "landing.monthlyCost": "Monatliche Kosten",
  "landing.hardwareNeeded": "Hardware nötig",
  "landing.installNeeded": "Installation",
  "landing.dataPrivacy": "Datenschutz",
  "landing.suitableAllLeagues": "Für alle Ligen geeignet",
  "landing.no": "Nein",
  "landing.yes": "Ja (Kamera)",
  "landing.proMount": "Profi-Montage",
  "landing.onDevice": "On-Device",
  "landing.cloudUpload": "Cloud-Upload",
  "landing.local": "Lokal",
  "landing.conditional": "Bedingt",
  "landing.faqTitle": "Häufige Fragen",
  "landing.faqDesc": "Alles, was du über FieldIQ wissen musst.",
  "landing.finalCtaTitle": "Bereit für datenbasiertes Training?",
  "landing.finalCtaDesc": "Starte noch heute — kostenlos und ohne Verpflichtung.",
  "landing.finalCtaBtn": "Jetzt kostenlos starten",
  "landing.product": "Produkt",
  "landing.help": "Hilfe",
  "landing.legal": "Rechtliches",
  "landing.imprint": "Impressum",
  "landing.privacyPolicy": "Datenschutz",
  "landing.termsOfService": "AGB",
  "landing.comparison": "Vergleich",
  "landing.copyright": "© 2026 FieldIQ. Alle Rechte vorbehalten.",
  "landing.madeWith": "Made with ❤️ in Deutschland",
  "landing.footerDesc": "KI-Spielanalyse für Amateurvereine. Nur mit Smartphone.",
  "landing.perMonth": "/Mo",
  "landing.from": "ab",
  "landing.gpsVests": "GPS-Westen",

  // FAQ answers
  "landing.faq1q": "Welche Smartphones werden unterstützt?",
  "landing.faq1a": "Alle modernen Smartphones mit aktuellem Browser (Chrome, Safari, Firefox). Ab Android 10 und iOS 15 aufwärts.",
  "landing.faq2q": "Wie genau ist die KI-Analyse?",
  "landing.faq2a": "Die KI-Analyse erkennt taktische Muster, Formationen und Gefahrenzonen mit ~70-80% Genauigkeit. Je besser die Kameraposition, desto genauer die Erkenntnisse.",
  "landing.faq3q": "Werden Videos in die Cloud hochgeladen?",
  "landing.faq3a": "Aus dem Video werden einzelne Frames (1 Bild pro 30 Sekunden) extrahiert und an die KI gesendet. Das Originalvideo bleibt auf deinem Gerät.",
  "landing.faq4q": "Kann ich FieldIQ kostenlos testen?",
  "landing.faq4a": "Ja! Jeder Plan kann 30 Tage kostenlos getestet werden. Keine Kreditkarte nötig.",
  "landing.faq5q": "Wie viele Kameras brauche ich?",
  "landing.faq5a": "1 Smartphone genügt. Einfach am Spielfeldrand aufstellen und das gesamte Feld filmen.",
  "landing.faq6q": "Funktioniert es auch bei Regen oder Dämmerung?",
  "landing.faq6a": "Ja, solange die Kamera ausreichend Kontrast hat. Bei Dunkelheit empfehlen wir Flutlicht.",
  "landing.faq7q": "Kann ich FieldIQ für Pressearbeit nutzen?",
  "landing.faq7a": "Ja! Generiere Vor-, Halbzeit- und Nachberichte in 3 Stilen: analytisch, als Social-Media-Post oder als Zeitungsartikel. Perfekt für Vereinswebsite, Instagram, WhatsApp-Gruppen oder lokale Presse.",
  "landing.faq8q": "Was muss ich während des Spiels manuell machen?",
  "landing.faq8a": "Fast nichts. Vor dem Spiel stellst du das Smartphone auf und wählst die Aufstellung (2 Min). Während des Spiels kannst du optional Events antippen (Tor, Karte). Die KI analysiert automatisch — nach dem Spiel ist der Report in ~2 Min fertig.",

  // Testimonials
  "landing.testimonial1": "Wir wussten nie, warum wir in der 2. Halbzeit immer Gegentore kassieren. FieldIQ hat gezeigt: Links wird's ab Minute 55 eng.",
  "landing.testimonial1Author": "Thomas M.",
  "landing.testimonial1Role": "Trainer, Bezirksliga Bayern",
  "landing.testimonial2": "Endlich objektive Daten statt Bauchgefühl. Der KI-Trainingsplan spart mir Stunden an Vorbereitung.",
  "landing.testimonial2Author": "Sarah K.",
  "landing.testimonial2Role": "Co-Trainerin, Landesliga NRW",
  "landing.testimonial3": "Wir nutzen die Reports für unsere Vereinswebsite und Instagram. Spart dem Pressewart 2 Stunden pro Spieltag.",
  "landing.testimonial3Author": "Michael R.",
  "landing.testimonial3Role": "Sportlicher Leiter, Kreisliga Hessen",

  // Plans
  "landing.plan1f1": "4 Spiele/Monat",
  "landing.plan1f2": "1 Team",
  "landing.plan1f3": "Basis-Reports",
  "landing.plan1f4": "E-Mail Support",
  "landing.plan2f1": "12 Spiele/Monat",
  "landing.plan2f2": "2 Vereinsteams",
  "landing.plan2f3": "Erweiterte Reports",
  "landing.plan2f4": "PDF Export",
  "landing.plan2f5": "Prioritäts-Support",
  "landing.plan3f1": "Unbegrenzte Spiele",
  "landing.plan3f2": "Alle Vereinsteams",
  "landing.plan3f3": "Alle Features",
  "landing.plan3f4": "Liga-Benchmark",
  "landing.plan3f5": "Dedizierter Support",

  // Install Guide
  "install.title": "Installationsanleitung",
  "install.subtitle": "Schritt für Schritt zum Tracking",
  "install.backToHome": "Zurück zur Startseite",
  "install.deviceGuide": "Gerätespezifische Anleitung",
  "install.deviceGuideDesc": "Wähle dein Gerät für eine maßgeschneiderte Anleitung. Ohne Auswahl wird die allgemeine Anleitung angezeigt.",
  "install.selectBrand": "Marke wählen",
  "install.selectModel": "Modell wählen",
  "install.readyStart": "Alles bereit? Starte jetzt mit deinem Verein.",
  "install.startFree": "Kostenlos loslegen",
  "install.ch1Title": "App installieren",
  "install.ch1Text": "FieldIQ ist eine Web-App (PWA). Oeffne den Browser auf deinem Smartphone und navigiere zur FieldIQ-Adresse. Tippe auf \"Zum Startbildschirm hinzufuegen\" (iOS: Teilen-Button > \"Zum Home-Bildschirm\"; Android: Drei-Punkte-Menu > \"Zum Startbildschirm hinzufuegen\"). Die App erscheint jetzt wie eine normale App auf deinem Geraet.",
  "install.ch2Title": "Kamera-Zugriff erlauben",
  "install.ch2Text": "Beim ersten Start fragt FieldIQ nach dem Zugriff auf deine Kamera. Tippe auf \"Erlauben\". Falls du versehentlich auf \"Ablehnen\" gedrueckt hast: Gehe in die Einstellungen deines Browsers > Website-Einstellungen > Kamera > Erlauben.",
  "install.ch3Title": "Smartphones positionieren",
  "install.ch3Text": "Platziere 2-3 Smartphones entlang der Seitenlinie, moeglichst erhoeht (ca. 1,5-2m). Du kannst sie an Absperrzaeune lehnen, auf Stative setzen oder Halterungen nutzen. Achte darauf, dass das gesamte Spielfeld von den Kameras abgedeckt wird. Tipp: Ein Smartphone in der Mitte und je eines an den 16-Meter-Linien ergibt die beste Abdeckung.",
  "install.ch4Title": "Tracking starten",
  "install.ch4Text": "Oeffne FieldIQ auf jedem Smartphone und navigiere zum aktuellen Spiel. Tippe auf \"Tracking starten\". Die KI beginnt automatisch, alle Spieler auf dem Feld zu erkennen und ihre Bewegungen aufzuzeichnen. Du siehst einen gruenen Indikator, wenn die Erkennung laeuft.",
  "install.ch5Title": "Nach dem Spiel",
  "install.ch5Text": "Tippe auf \"Tracking beenden\". Die Positionsdaten werden automatisch an FieldIQ uebertragen und analysiert. Nach wenigen Sekunden stehen dir Heatmaps, Laufdistanzen, Sprints und Topspeed fuer jeden Spieler zur Verfuegung. Tipp: Stelle sicher, dass dein Smartphone eine Internetverbindung hat (WLAN oder Mobilfunk).",

  // Upgrade Modal
  "upgrade.title": "Plan upgraden",
  "upgrade.desc": "Du hast das Limit deines aktuellen Plans erreicht. Upgrade für mehr Spiele pro Monat.",

  // Confirm Dialog
  "confirm.cancel": "Abbrechen",

  // Compare Page
  "compare.title": "FieldIQ vs. Alternativen",
  "compare.subtitle": "Objektiver Vergleich: Was bekomme ich für mein Geld?",
  "compare.desc": "Ein sachlicher Überblick über die gängigen Analyse-Lösungen im Amateurfußball — ohne Marketing-Versprechen.",
  "compare.fieldiq": "FieldIQ",
  "compare.gpsVests": "GPS-Westen-Systeme",
  "compare.cameraTracking": "Kamera-Tracking-Lösungen",
  "compare.manualApps": "Manuelle Statistik-Apps",
  "compare.monthlyCost": "Monatliche Kosten",
  "compare.hardwareInvestment": "Hardware-Investition",
  "compare.setupEffort": "Einrichtungsaufwand",
  "compare.tacticalAnalysis": "Taktische Analyse",
  "compare.aiReports": "KI-Berichte",
  "compare.pressingAnalysis": "Pressing-Analyse",
  "compare.opponentScouting": "Gegner-Scouting",
  "compare.gdprCompliance": "DSGVO-Konformität",
  "compare.leagueSuitability": "Liga-Eignung",
  "compare.fiq.cost": "ab 49 €/Monat",
  "compare.fiq.hardware": "Kein — vorhandenes Smartphone",
  "compare.fiq.setup": "2 Minuten, keine Schulung",
  "compare.fiq.tactical": "Formationen, Pressing, Zonen — automatisch",
  "compare.fiq.reports": "Vor-, Halbzeit-, Nachbericht in 3 Stilen",
  "compare.fiq.pressing": "Vollautomatisch mit KI",
  "compare.fiq.scouting": "Automatischer Scouting-Report",
  "compare.fiq.gdpr": "DSGVO-konform, keine Gesichtserkennung",
  "compare.fiq.league": "Kreisliga bis Regionalliga",
  "compare.gps.cost": "200–500 €/Monat + Lizenzen",
  "compare.gps.hardware": "5.000–15.000 € (Westen + Empfänger)",
  "compare.gps.setup": "Professionelle Installation nötig",
  "compare.gps.tactical": "Nur physische Daten (Distanz, Speed)",
  "compare.gps.reports": "Physische Leistungsreports",
  "compare.gps.pressing": "Nicht verfügbar",
  "compare.gps.scouting": "Nicht verfügbar",
  "compare.gps.gdpr": "Personenbezogene Sensordaten",
  "compare.gps.league": "Ab Regionalliga / Profi",
  "compare.cam.cost": "100–300 €/Monat",
  "compare.cam.hardware": "800–2.000 € (Spezialkamera)",
  "compare.cam.setup": "Kamera-Montage + Kalibrierung",
  "compare.cam.tactical": "Video-Clips, manuelle Analyse",
  "compare.cam.reports": "Highlight-Clips",
  "compare.cam.pressing": "Manuell / eingeschränkt",
  "compare.cam.scouting": "Nicht automatisiert",
  "compare.cam.gdpr": "Videoaufnahmen aller Personen",
  "compare.cam.league": "Ab Landesliga",
  "compare.manual.cost": "0–20 €/Monat",
  "compare.manual.hardware": "Keins",
  "compare.manual.setup": "Sofort nutzbar",
  "compare.manual.tactical": "Nur manuell erfasste Events",
  "compare.manual.reports": "Einfache Statistik-Tabellen",
  "compare.manual.pressing": "Nicht möglich",
  "compare.manual.scouting": "Nicht möglich",
  "compare.manual.gdpr": "Unproblematisch",
  "compare.manual.league": "Alle Ligen",
  "compare.whyDifferent": "Warum FieldIQ anders ist",
  "compare.whyDifferentDesc": "FieldIQ kombiniert die Einfachheit einer App mit der Analysetiefe professioneller Systeme — ohne teure Hardware, ohne Schulung, ohne Vertragsbindung.",
  "compare.disclaimer": "Stand: März 2026. Angaben basieren auf öffentlich verfügbaren Informationen und können je nach Anbieter und Tarif variieren.",
  "compare.backToHome": "Zurück zur Startseite",
  "compare.startNow": "Jetzt starten",
  "compare.included": "Inklusive",
  "compare.notAvailable": "Nicht verfügbar",
  "compare.limited": "Eingeschränkt",
};


// Englisch kommt als eigenes Paket nach; bis dahin (und für fehlende Schlüssel) gilt Deutsch.
let enDict: TranslationDict | null = null;
let enLoading: Promise<TranslationDict> | null = null;

function loadEnglish(): Promise<TranslationDict> {
  if (!enLoading) {
    enLoading = import("./i18n-en")
      .then((module) => {
        enDict = module.en;
        return module.en;
      })
      .catch((error) => {
        enLoading = null; // nächster Sprachwechsel versucht es erneut
        throw error;
      });
  }
  return enLoading;
}

function readSavedLanguage(): Language {
  try {
    return localStorage.getItem("fieldiq-lang") === "en" ? "en" : "de";
  } catch {
    return "de";
  }
}

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readSavedLanguage);
  const [englishReady, setEnglishReady] = useState(() => enDict !== null);

  useEffect(() => {
    document.documentElement.lang = language;
    if (language !== "en" || enDict) return;
    let cancelled = false;
    loadEnglish()
      .then(() => {
        if (!cancelled) setEnglishReady(true);
      })
      .catch(() => {
        // Kein Netz: Texte bleiben deutsch, die App funktioniert weiter.
      });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem("fieldiq-lang", lang);
    } catch {
      // privater Modus: Auswahl gilt nur für diese Sitzung
    }
  }, []);

  const t = useCallback((key: string, params?: Record<string, string | number>) => {
    const dict = language === "en" && englishReady ? enDict : de;
    let text = dict?.[key] ?? de[key] ?? key;
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        text = text.replace(`{${k}}`, String(v));
      });
    }
    return text;
  }, [language, englishReady]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Defensive fallback for HMR edge-cases — return German defaults
    const fallbackT = (key: string) => de[key] ?? key;
    return { language: "de" as Language, setLanguage: () => {}, t: fallbackT };
  }
  return ctx;
}

export function useLocale() {
  const { language } = useTranslation();
  return language === "de" ? "de-DE" : "en-US";
}
