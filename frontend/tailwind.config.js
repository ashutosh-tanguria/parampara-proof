/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: {
          50: '#FFFDF9',
          100: '#F9F5EB',
          200: '#F1EADB',
          300: '#EADFCF',
          400: '#D5C4AC',
        },
        forest: {
          DEFAULT: '#203C31',
          800: '#203C31',
          900: '#0E281C',
          light: '#1B4332',
          accent: '#2D6A4F',
        },
        terracotta: {
          DEFAULT: '#A6442D',
          hover: '#B03D25',
          light: '#E07A5F',
          dark: '#8C301D',
          text: '#963E28', // 5.7:1 on parchment, for small text
          50: '#FDF4F2',
        },
        ochre: {
          DEFAULT: '#D4A373',
          light: '#E9C46A',
          50: '#FBF3E4',
        },
        burgundy: {
          DEFAULT: '#6B1D2C',
          dark: '#4A121D',
          light: '#8E2A3D',
          50: '#FAF1F3',
          100: '#F3DFE3',
        },
        ink: '#292524',
        muted: '#6B5E55', // 5.8:1 on parchment
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'Cambria', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '8px', control: '6px' },
      boxShadow: {
        warm: '0 4px 20px -2px rgba(41, 37, 36, 0.08), 0 2px 6px -1px rgba(41, 37, 36, 0.04)',
        'warm-lg': '0 10px 25px -3px rgba(41, 37, 36, 0.12), 0 4px 10px -2px rgba(41, 37, 36, 0.06)',
      },
      fontSize: {
        display: ['2.5rem', { lineHeight: '3rem' }],
      },
      screens: { xs: '390px' },
    },
  },
  plugins: [],
}
