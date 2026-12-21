import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import typography from "@tailwindcss/typography";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        // Matchday-Design: Anzeigetafel-Farben
        chalk: "hsl(var(--chalk))",
        ink: "hsl(var(--ink))",
        raised: "hsl(var(--raised))",
        "yellow-card": "hsl(var(--yellow-card))",
        "red-card": "hsl(var(--red-card))",
        win: "hsl(var(--win))",
        club: {
          DEFAULT: "hsl(var(--club))",
          2: "hsl(var(--club-2))",
        },
        pitch: "hsl(var(--pitch))",
        "pitch-line": "hsl(var(--pitch-line))",
        "pitch-dark": "hsl(var(--pitch-dark))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        display: ['Barlow Condensed', 'Arial Narrow', 'system-ui', 'sans-serif'],
        body: ['Barlow', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "glow-pulse": {
          "0%, 100%": { boxShadow: "0 0 20px hsl(160 84% 32% / 0.1)" },
          "50%": { boxShadow: "0 0 40px hsl(160 84% 32% / 0.25)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.5s ease-out forwards",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
      },
      // Fließtext (Rechtstexte, KI-Antworten) in den App-Farben. Die Farbvariablen wechseln
      // mit Hell/Dunkel, deshalb sind die "invert"-Werte gleich und prose-invert ist unschädlich.
      typography: () => {
        const colors = {
          body: "hsl(var(--foreground))",
          headings: "hsl(var(--foreground))",
          lead: "hsl(var(--muted-foreground))",
          links: "hsl(var(--foreground))",
          bold: "hsl(var(--foreground))",
          counters: "hsl(var(--muted-foreground))",
          bullets: "hsl(var(--muted-foreground))",
          hr: "hsl(var(--border))",
          quotes: "hsl(var(--foreground))",
          "quote-borders": "hsl(var(--border))",
          captions: "hsl(var(--muted-foreground))",
          kbd: "hsl(var(--foreground))",
          code: "hsl(var(--foreground))",
          "pre-code": "hsl(var(--foreground))",
          "pre-bg": "hsl(var(--muted))",
          "th-borders": "hsl(var(--border))",
          "td-borders": "hsl(var(--border))",
        };
        const css: Record<string, string> = {};
        for (const [key, value] of Object.entries(colors)) {
          css[`--tw-prose-${key}`] = value;
          css[`--tw-prose-invert-${key}`] = value;
        }
        return { DEFAULT: { css } };
      },
    },
  },
  // typography war installiert, aber nicht eingebunden: prose-Klassen wirkten bisher gar nicht.
  plugins: [animate, typography],
} satisfies Config;
