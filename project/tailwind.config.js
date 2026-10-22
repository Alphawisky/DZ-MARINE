/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Deep marine navy — primary brand color
        navy: {
          50: '#f0f6fb',
          100: '#ddeaf6',
          200: '#c2d9ee',
          300: '#96bde0',
          400: '#629bd0',
          500: '#3f7cbe',
          600: '#2f63a5',
          700: '#284f86',
          800: '#25436e',
          900: '#233a5d',
          950: '#0e1c33',
        },
        // Brass/amber accent for featured/sponsored highlights
        brass: {
          50: '#fbf8eb',
          100: '#f6efcd',
          200: '#eedd9d',
          300: '#e4c663',
          400: '#dcb03a',
          500: '#c99425',
          600: '#b0751d',
          700: '#8d571b',
          800: '#75461d',
          900: '#643b1c',
          950: '#3a1f0d',
        },
        // Public platform palette — vivid marine blue, light surfaces
        ocean: {
          50: '#f0f7fb',
          100: '#dcecf7',
          200: '#bee0f1',
          300: '#8ecce8',
          400: '#57b0da',
          500: '#2f92c6',
          600: '#2076aa',
          700: '#1c608c',
          800: '#1b5074',
          900: '#1a4462',
          950: '#0b2a40',
        },
        // Sea-glass accent for trust cues and highlights
        aqua: {
          50: '#edfbf9',
          100: '#d3f5f0',
          200: '#a9eae4',
          300: '#74d9d2',
          400: '#3fbfba',
          500: '#22a39f',
          600: '#17827f',
          700: '#176865',
          800: '#175452',
          900: '#174645',
          950: '#072827',
        },
        // Warm sand for featured/sponsored accents
        sand: {
          50: '#fdf9ed',
          100: '#f9efcf',
          200: '#f1dc9b',
          300: '#e8c263',
          400: '#e0a93c',
          500: '#cf8d26',
          600: '#b26c1e',
          700: '#8e4f1c',
          800: '#753f1d',
          900: '#63351b',
          950: '#391a0b',
        },
        // Cool, very light surfaces for the public shell
        foam: {
          50: '#fbfdfe',
          100: '#f5f9fc',
          200: '#edf4f9',
          300: '#e2edf5',
          400: '#d4e3ef',
        },
      },
      boxShadow: {
        soft: '0 1px 3px 0 rgb(14 28 51 / 0.06), 0 1px 2px -1px rgb(14 28 51 / 0.06)',
        lift: '0 10px 30px -8px rgb(14 28 51 / 0.18)',
        glow: '0 0 0 1px rgb(220 176 58 / 0.35), 0 4px 16px -4px rgb(220 176 58 / 0.25)',
        pub: '0 1px 2px rgb(11 42 64 / 0.04), 0 10px 30px -24px rgb(11 42 64 / 0.18)',
        'pub-lg': '0 24px 60px -32px rgb(11 42 64 / 0.35)',
        'pub-ring': '0 0 0 3px rgb(47 146 198 / 0.16)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        arabic: ['Cairo', 'Tajawal', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
