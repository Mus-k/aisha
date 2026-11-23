import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fdf6f3",
          100: "#fbeae2",
          200: "#f7d4c5",
          300: "#f0b59c",
          400: "#e68b67",
          500: "#dc683d",
          600: "#c74f29",
          700: "#a63d1f",
          800: "#89341e",
          900: "#712e1d",
        },
      },
    },
  },
  plugins: [],
};

export default config;
