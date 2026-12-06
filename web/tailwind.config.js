/** @type {import('tailwindcss').Config} */
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: ['selector', ':is(.dark, :root:has(> head > meta[name="color-scheme"][content="dark"]))'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Bricolage Grotesque"', '"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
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
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b'
        },
        violet: {
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0f766e'
        },
        aqua: {
          400: '#fbbf24',
          500: '#d97706'
        },
        success: '#10b981',
        warning: '#f59e0b',
        error: '#ef4444'
      },
      boxShadow: {
        soft: 'var(--shadow-soft)',
        lift: 'var(--shadow-lift)',
        glass: 'var(--shadow-glass)',
        glow: '0 14px 34px -12px rgba(5, 150, 105, 0.45)',
        'glow-sm': '0 6px 18px -6px rgba(5, 150, 105, 0.48)',
        cyber: '0 0 0 1px rgba(16, 185, 129, 0.22), 0 22px 48px -20px rgba(6, 78, 59, 0.55)'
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
