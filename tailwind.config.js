/** @type {import('tailwindcss').Config} */

// Colores de marca: viven como CSS vars (OKLCH) en src/styles.css.
// color-mix permite los modificadores de opacidad de Tailwind (bg-brand-indigo/10).
const brand = name => `color-mix(in oklab, var(--brand-${name}) calc(<alpha-value> * 100%), transparent)`;

module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          indigo: brand('indigo'),
          orange: brand('orange'),
          purple: brand('purple'),
          gold:   brand('gold'),
          canvas: brand('canvas'),
        },
      },
    },
  },
  plugins: [],
};
