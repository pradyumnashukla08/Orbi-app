/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        orbi: {
          bg: "#09090B",
          card: "#121216",
          cardHover: "#1A1A21",
          border: "#23232B",
          borderLight: "#343440",
          primary: "#7C5CFF",
          primaryDark: "#6344E0",
          glow: "#A78BFA",
          text: "#F4F4F5",
          textMuted: "#A1A1AA",
        },
      },
    },
  },
  plugins: [],
};
