/** @type {import('tailwindcss').Config} */
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: ['selector', ':is(.dark, :root:has(> head > meta[name="color-scheme"][content="dark"]))'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace']
      },
      colors: {
        // Adaptive semantic scale backed by CSS variables in index.css
        ink: {
          50: c('ink-50'),
          100: c('ink-100'),
          200: c('ink-200'),
          300: c('ink-300'),
          400: c('ink-400'),
          500: c('ink-500'),
          600: c('ink-600'),
          700: c('ink-700'),
          800: c('ink-800'),
          900: c('ink-900'),
          950: c('ink-950')
        },
        surface: {
          DEFAULT: c('surface'),
          2: c('surface-2'),
          3: c('surface-3')
        },
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#1e40af',
          700: '#1e3a8a',
          800: '#172554',
          900: '#0f172a'
        },
        violet: {
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#1e40af'
        },
        aqua: {
          400: '#38bdf8',
          500: '#0ea5e9'
        },
        success: '#16a34a',
        warning: '#f59e0b',
        error: '#ef4444'
      },
      boxShadow: {
        soft: 'var(--shadow-soft)',
        lift: 'var(--shadow-lift)',
        glass: 'var(--shadow-glass)',
        glow: '0 12px 32px -10px rgba(59, 130, 246, 0.45)',
        'glow-sm': '0 6px 18px -6px rgba(59, 130, 246, 0.5)',
        cyber: '0 0 0 1px rgba(59, 130, 246, 0.22), 0 18px 42px -18px rgba(30, 64, 175, 0.5)'
      },
      borderRadius: {
        glass: '20px'
      },
      animation: {
        'fade-up': 'fade-up 0.45s cubic-bezier(0.22,1,0.36,1) both',
        'fade-in': 'fade-in 0.35s ease both',
        'slide-in': 'slide-in 0.4s cubic-bezier(0.22,1,0.36,1) both',
        'scale-in': 'scale-in 0.3s cubic-bezier(0.22,1,0.36,1) both',
        float: 'float 7s ease-in-out infinite',
        'float-slow': 'float 11s ease-in-out infinite',
        'pulse-glow': 'pulse-glow 5s ease-in-out infinite',
        shimmer: 'shimmer 1.8s linear infinite'
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(12px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'slide-in': { '0%': { opacity: '0', transform: 'translateX(-16px)' }, '100%': { opacity: '1', transform: 'translateX(0)' } },
        'scale-in': { '0%': { opacity: '0', transform: 'scale(0.97)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        'pulse-glow': { '0%,100%': { opacity: '0.5' }, '50%': { opacity: '0.85' } },
        shimmer: { '0%': { backgroundPosition: '-700px 0' }, '100%': { backgroundPosition: '700px 0' } }
      }
    }
  },
  plugins: []
};
