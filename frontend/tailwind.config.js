/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sage: '#9caf88',
        concrete: '#a7a7a7',
        amberburn: '#cc5500',
        obsidian: '#090b0a',
        charcoal: '#111513',
        graphite: '#181d1a',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        aurora: '0 0 26px -4px rgba(156, 175, 136, 0.45)',
        'aurora-amber': '0 0 24px -4px rgba(204, 85, 0, 0.45)',
        glass: '0 12px 36px -8px rgba(0, 0, 0, 0.65)',
      },
    },
  },
  plugins: [],
};
