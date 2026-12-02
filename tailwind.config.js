/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#14181C',
        card: '#1E242B',
        line: '#2C3440',
        muted: '#99AABB',
        accent: '#00E054',
        ember: '#FF8000',
        danger: '#EF4444',
      },
    },
  },
  plugins: [],
};
