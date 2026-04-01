/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: {
          50:  '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#4c1d95',
        },
        surface: '#0f0f13',
        card:    '#1a1a24',
        border:  '#2a2a3a',
      },
      fontFamily: {
        sans:   ['Inter-Regular',   'System'],
        medium: ['Inter-Medium',    'System'],
        bold:   ['Inter-Bold',      'System'],
        black:  ['Inter-Black',     'System'],
      },
    },
  },
  plugins: [],
};
