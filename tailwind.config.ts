import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#182028",
        paper: "#f4efe8",
        sand: "#e7ddcc",
        ember: "#b8682b",
        pine: "#335949",
        danger: "#a43f3f",
      },
      fontFamily: {
        sans: ["'Manrope'", "system-ui", "sans-serif"],
        display: ["'Fraunces'", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 20px 60px rgba(24, 32, 40, 0.10)",
      },
    },
  },
  plugins: [],
};

export default config;
