import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./data/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        hooma: {
          background: "#FAFAF7",
          text: "#202B29",
          accent: "#AE432A",
          secondary: "#F2CE82",
          muted: "#606B67",
          panel: "#EDF1ED",
        },
      },
      fontFamily: {
        sans: ["Avenir Next", "Avenir", "Nunito Sans", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 8px 32px rgba(32, 43, 41, 0.07)",
      },
    },
  },
  plugins: [],
};

export default config;
