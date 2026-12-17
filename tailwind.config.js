/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#F2F5FB',
          100: '#E3E9F6',
          200: '#C3CFE7',
          300: '#94A9D1',
          400: '#5F7DB5',
          500: '#3C5B97',
          600: '#2A447B',
          700: '#1E3364',
          800: '#14244B',
          900: '#0C1938',
          950: '#081128',
        },
        electric: {
          50: '#EEF4FF',
          100: '#DCE7FF',
          200: '#BCD1FF',
          300: '#8FB0FF',
          400: '#5B88FF',
          500: '#2F6BFF',
          600: '#1F54EB',
          700: '#1942C7',
          800: '#1938A0',
          900: '#1A337E',
        },
        ink: '#111827',
        canvas: '#F4F6FB',
        success: '#16A34A',
        warning: '#F59E0B',
        danger: '#DC2626',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 16px -6px rgba(16, 24, 40, 0.08)',
        cardHover: '0 2px 4px rgba(16, 24, 40, 0.04), 0 12px 28px -10px rgba(16, 24, 40, 0.14)',
        pop: '0 18px 44px -12px rgba(8, 17, 40, 0.28)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(18px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
        'fade-in': 'fade-in 0.2s ease-out both',
        'scale-in': 'scale-in 0.2s ease-out both',
        'slide-in-right': 'slide-in-right 0.25s ease-out both',
      },
    },
  },
  plugins: [],
};
