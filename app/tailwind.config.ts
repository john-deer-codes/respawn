import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/providers/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        respawn: {
          neon: "#39FF14",
          "neon-dim": "#2bcc10",
          "neon-glow": "#39FF1440",
          dark: "#0a0a0a",
          "dark-lighter": "#111111",
          "dark-card": "#151515",
          "dark-border": "#1e1e1e",
          purple: "#9945FF",
          "purple-dim": "#7a37cc",
          "purple-glow": "#9945FF40",
          danger: "#FF4545",
          warning: "#FFB800",
          muted: "#666666",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      animation: {
        "pulse-neon": "pulse-neon 2s ease-in-out infinite",
        "pulse-capture": "pulse-capture 0.6s ease-out",
        "glow-border": "glow-border 3s ease-in-out infinite",
        "fade-in": "fade-in 0.5s ease-out",
        "slide-up": "slide-up 0.5s ease-out",
        "grid-reveal": "grid-reveal 0.3s ease-out",
        flicker: "flicker 3s linear infinite",
      },
      keyframes: {
        "pulse-neon": {
          "0%, 100%": {
            boxShadow: "0 0 5px #39FF14, 0 0 10px #39FF1440",
          },
          "50%": {
            boxShadow:
              "0 0 10px #39FF14, 0 0 20px #39FF1480, 0 0 30px #39FF1440",
          },
        },
        "pulse-capture": {
          "0%": {
            transform: "scale(1.3)",
            opacity: "0.5",
          },
          "100%": {
            transform: "scale(1)",
            opacity: "1",
          },
        },
        "glow-border": {
          "0%, 100%": {
            borderColor: "#39FF1440",
          },
          "50%": {
            borderColor: "#39FF14",
          },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "slide-up": {
          "0%": { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "grid-reveal": {
          "0%": { opacity: "0", transform: "scale(0.8)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        flicker: {
          "0%, 19.999%, 22%, 62.999%, 64%, 64.999%, 70%, 100%": {
            opacity: "1",
          },
          "20%, 21.999%, 63%, 63.999%, 65%, 69.999%": {
            opacity: "0.4",
          },
        },
      },
      boxShadow: {
        neon: "0 0 5px #39FF14, 0 0 10px #39FF1440",
        "neon-lg":
          "0 0 10px #39FF14, 0 0 20px #39FF1480, 0 0 40px #39FF1440",
        purple: "0 0 5px #9945FF, 0 0 10px #9945FF40",
        "purple-lg":
          "0 0 10px #9945FF, 0 0 20px #9945FF80, 0 0 40px #9945FF40",
      },
      backgroundImage: {
        "grid-pattern":
          "linear-gradient(rgba(57, 255, 20, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(57, 255, 20, 0.03) 1px, transparent 1px)",
      },
      backgroundSize: {
        "grid-pattern": "40px 40px",
      },
    },
  },
  plugins: [],
};

export default config;
