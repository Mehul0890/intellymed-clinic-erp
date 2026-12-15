/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        clinic: {
          cream: '#FAF8F2',
          creamDeep: '#F2EFE6',
          surface: '#F1EFE7',
          surfaceHover: '#E9E6DC',
          black: '#111111',
          charcoal: '#1A1A1A',
          pink: '#F7C2E1',
          pinkSoft: '#FAD9EC',
          pinkAccent: '#F39CD0',
          blue: '#B8D4F6',
          blueSoft: '#D9E8FB',
          yellow: '#F5DF7D',
          yellowSoft: '#FAF0BA',
          green: '#A5C77F',
          greenSoft: '#DDF0C8',
          muted: '#7B7973',
          border: '#E5E1D6',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        '4xl': '28px',
        '3xl': '24px',
        '2xl': '18px',
      },
      boxShadow: {
        soft: '0 4px 20px rgba(17, 17, 17, 0.04)',
        card: '0 2px 10px rgba(17, 17, 17, 0.03)',
        frame: '0 12px 48px rgba(17, 17, 17, 0.08)',
      },
    },
  },
  plugins: [],
};
