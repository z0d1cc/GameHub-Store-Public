/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        white: "#f5f2ff",
        ink: {
          950: "#06050c",
          900: "#0a0814",
          850: "#0f0c1b",
          800: "#141024",
          750: "#1b1531",
          700: "#251c40",
          600: "#34285a",
        },
        electric: "#5b7cff",
        aqua: "#2ee6d6",
      },
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        display: ['"Sora Variable"', "Sora", "Inter", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        bevel: "inset 0 1px 0 0 rgba(255,255,255,0.12), inset 0 -1px 0 0 rgba(0,0,0,0.45)",
        plate:
          "inset 0 1px 0 0 rgba(255,255,255,0.07), 0 2px 0 0 rgba(4,3,10,0.85), 0 24px 48px -24px rgba(0,0,0,0.95)",
        lift:
          "inset 0 1px 0 0 rgba(255,255,255,0.1), 0 3px 0 0 rgba(4,3,10,0.9), 0 40px 64px -28px rgba(0,0,0,0.98), 0 0 60px -24px rgba(217,70,239,0.3)",
        key:
          "inset 0 1px 0 0 rgba(255,255,255,0.25), inset 0 -2px 0 0 rgba(0,0,0,0.25), 0 4px 0 0 rgba(4,3,10,0.9), 0 16px 28px -14px rgba(0,0,0,0.85)",
        glow: "0 0 0 1px rgba(139,92,246,0.14), 0 28px 60px -28px rgba(139,92,246,0.75)",
        "glow-magenta": "0 28px 60px -26px rgba(233,53,193,0.7)",
        card: "0 30px 80px -30px rgba(0,0,0,0.92)",
        "inner-line": "inset 0 1px 0 0 rgba(255,255,255,0.08)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-600px 0" },
          "100%": { backgroundPosition: "600px 0" },
        },
        floaty: {
          "0%, 100%": { transform: "translate3d(0, 0, 0)" },
          "50%": { transform: "translate3d(0, -10px, 0)" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
        sweep: {
          "0%": { transform: "translateX(-120%) skewX(-18deg)" },
          "100%": { transform: "translateX(220%) skewX(-18deg)" },
        },
      },
      animation: {
        floaty: "floaty 6s ease-in-out infinite",
        "pulse-glow": "pulseGlow 3.2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
