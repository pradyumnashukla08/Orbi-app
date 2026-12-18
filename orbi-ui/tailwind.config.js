/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        orbi: {
          bg: "#FAF7F2",
          card: "#FFFFFF",
          cardHover: "#F2EDE4",
          border: "#E6DFD3",
          borderLight: "#D5CCC0",
          primary: "#2563EB",
          primaryDark: "#1D4ED8",
          glow: "#0284C7",
          text: "#18181B",
          textMuted: "#64748B",
        },
      },
    },
  },
  plugins: [],
};
