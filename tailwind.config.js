/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        graphite: {
          50: '#f5f6f7',
          100: '#e6e8ea',
          200: '#c9cdd1',
          300: '#a3a9af',
          400: '#747b83',
          500: '#565d64',
          600: '#3f454b',
          700: '#2c3136',
          800: '#1c2024',
          900: '#121518',
          950: '#0a0c0e',
        },
        ivory: {
          50: '#fdfdfb',
          100: '#f7f6f0',
          200: '#eceade',
          300: '#dcd9ca',
          400: '#bfb9a3',
        },
        copper: {
          400: '#c97f4a',
          500: '#b86a3a',
          600: '#9a5530',
        },
        olive: {
          400: '#8a8f5a',
          500: '#6f7445',
          600: '#565a35',
        },
        gold: {
          400: '#d4af6a',
          500: '#c19a4e',
        },
        alert: {
          400: '#d05a4a',
          500: '#b8443a',
          600: '#9a352e',
        },
        ok: {
          400: '#6a8f5a',
          500: '#52744a',
        },
        amber: {
          400: '#d4a64a',
          500: '#b88a3a',
        },
        line: '#2c3136',
        ink: '#eceade',
        mute: '#747b83',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
