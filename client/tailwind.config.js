/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: { 950: '#05060f', 900: '#0a0c1d', 800: '#11142b', 700: '#1a1e3d', 600: '#272c55' },
        pilot: { violet: '#8b5cf6', cyan: '#22d3ee', lime: '#a3e635', pink: '#f472b6', amber: '#fbbf24' },
      },
      boxShadow: {
        glow: '0 0 40px -8px rgba(139,92,246,.65)',
        cyan: '0 0 30px -6px rgba(34,211,238,.7)',
      },
    },
  },
  plugins: [],
};
