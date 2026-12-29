/** @type {import('tailwindcss').Config} */
const withAlpha = (v) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: '#132436',
          'blue-light': '#1d3a54',
          'blue-deep': '#0c1826',
          gold: '#DBC067',
          red: '#E05A66',
          cardio: '#38BDF8'
        },
        app: {
          bg: withAlpha('--app-bg'),
          surface: withAlpha('--app-surface'),
          'surface-deep': withAlpha('--app-surface-deep'),
          'surface-2': withAlpha('--app-surface-2'),
          text: withAlpha('--app-text'),
          muted: withAlpha('--app-muted'),
          border: withAlpha('--app-border'),
          hover: withAlpha('--app-hover'),
          strength: withAlpha('--app-strength'),
          'on-strength': withAlpha('--app-on-strength'),
          cardio: withAlpha('--app-cardio'),
          danger: withAlpha('--app-danger'),
          success: withAlpha('--app-success')
        }
      },
      fontFamily: {
        display: ['"Archivo Black"', 'system-ui', 'sans-serif'],
        body: ['Montserrat', 'system-ui', '-apple-system', 'sans-serif']
      }
    }
  },
  plugins: []
};
