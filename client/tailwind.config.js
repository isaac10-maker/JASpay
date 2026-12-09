/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Identité JASpay — Bleu marine profond, bleu électrique modéré
        marine: {
          900: '#0f172a', // Bleu marine profond
          800: '#1e293b',
          700: '#334155',
        },
        electric: {
          300: '#7dd3fc',
          400: '#38bdf8', // Bleu électrique modéré
          500: '#0ea5e9',
          600: '#0284c7',
        },
        // Fond spatial
        space: {
          900: '#090a0f', // Noir bleuté profond
          800: '#111827',
          700: '#1f2937',
        },
        offwhite: '#f8fafc', // Blanc cassé
        gray: {
          100: '#f1f5f9', // Gris clair
          200: '#e2e8f0',
        },
        success: {
          DEFAULT: '#22c55e',
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a', // Vert validé pour opérations validées
          700: '#15803d',
        },
        // --- Design System Stadium ---------------------------------------
        // Ajoutees au bloc existant : electric/marine/space/danger restent
        // intacts, les pages en production ne changent pas.
        stadium: {
          nuit: '#050b18',
          nuit2: '#0a1b33',
          nuit3: '#12263f',
          anthracite: '#151a21',
          vert: '#a3e635',
          vertFonce: '#65a30d',
          cyan: '#22d3ee',
          cyanFonce: '#0e7490',
          brume: '#e8f4ff',
          cendre: '#9fb3c8',
        },
        danger: {
          DEFAULT: '#ef4444',
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626', // Rouge pour erreurs et rejets
          700: '#b91c1c',
        },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        // Design System Stadium : Space Grotesk pour les titres, avec repli
        // système immédiat (aucune requête bloquante). Chargée en `swap` via
        // <link> dans index.html. Si la police ne charge pas, l'interface
        // reste parfaitement lisible.
        display: ['"Space Grotesk"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        // Inter pour le texte courant.
        text: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      // Échelles d'espacement et de rayon : une seule source de vérité.
      borderRadius: {
        stadium: '0.75rem',
        'stadium-lg': '1.25rem',
      },
      boxShadow: {
        // Halo du vert de marque, utilisé avec parcimonie (état actif seulement).
        halo: '0 0 0 1px rgba(163, 230, 53, 0.35), 0 8px 32px -8px rgba(163, 230, 53, 0.45)',
        'halo-cyan': '0 0 0 1px rgba(34, 211, 238, 0.35), 0 8px 32px -8px rgba(34, 211, 238, 0.4)',
        panneau: '0 24px 64px -16px rgba(0, 0, 0, 0.75)',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(12px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
};
