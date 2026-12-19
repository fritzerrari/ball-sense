import { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from "react";

export type Language = "de" | "en";

type TranslationDict = Record<string, string>;

const de: TranslationDict = {
  "nav.signout": "Abmelden",
  "nav.more": "Mehr",
  "common.save": "Speichern",
  "common.cancel": "Abbrechen",
  "common.confirm": "Bestätigen",
  "common.delete": "Löschen",
  "common.add": "Hinzufügen",
  "common.error": "Fehler",
  "common.name": "Name",
  "common.install": "Installieren",
  "common.upgrade": "Upgraden",
  "common.copy": "Kopieren",
  "common.share": "Teilen",
  "dashboard.seasonTrend": "Saisonverlauf",
  "dashboard.possession": "Ballbesitz (%)",
  "dashboard.setupTitle": "Einrichtung",
  "dashboard.setupDone": "{count}/{total} erledigt",
  "dashboard.clubCreated": "Verein erstellt",
  "dashboard.addPlayers": "Spieler hinzufügen",
  "dashboard.addField": "Spielfeld anlegen",
  "pwa.install": "FieldIQ installieren",
  "pwa.desc": "Für den schnellsten Zugang zum Homescreen hinzufügen.",
  "matches.setup": "Einrichtung",
  "matches.live": "Live",
  "matches.processing": "Verarbeitung",
  "matches.completed": "Abgeschlossen",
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
  "settings.unlimited": "Unbegrenzt",
  "settings.matchesPerMonth": "Spiele/Mo",
  "matchReport.distance": "Distanz",
  "report.title": "KI-Bericht generieren",
  "report.subtitle": "Erstelle automatisch einen Vor- oder Spielbericht mit KI-Analyse. Max. 5 Berichte pro Tag.",
  "report.type": "Typ",
  "report.length": "Länge",
  "report.short": "Kurz",
  "report.medium": "Mittel",
  "report.long": "Ausführlich",
  "report.style": "Stil",
  "report.generate": "Bericht generieren",
  "report.cancel": "Abbrechen",
  "report.copied": "Bericht kopiert!",
  "report.downloadStarted": "Download gestartet",
  "report.error": "Fehler bei der Berichtsgenerierung",
  "report.connectionError": "Verbindungsfehler",
  "upgrade.title": "Plan upgraden",
  "upgrade.desc": "Du hast das Limit deines aktuellen Plans erreicht. Upgrade für mehr Spiele pro Monat.",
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
