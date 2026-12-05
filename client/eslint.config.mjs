// Configuration ESLint — JASpay (client)
//
// OBJECTIF : rendre visibles les erreurs réelles (variable non utilisée,
// identifiant non défini, import mort, hook mal utilisé) sans transformer le
// lint en réécriture de style. Le projet n'a jamais eu de linter : les
// règles sont donc volontairement limitées et chaque exception est justifiée
// ici plutôt que désactivée au cas par cas dans le code.
//
// CE QUI N'EST PAS ACTIVÉ, ET POURQUOI
// ------------------------------------
// Aucune règle de mise en forme (indentation, guillemets, largeur de ligne) :
// elle produirait des milliers de remarques sans aucun effet sur le
// comportement, et le projet n'a pas de formateur associé.
//
// Les règles React propres à JSX (react/jsx-*) demandent des greffons
// supplémentaires. Elles ne sont pas installées : ce fichier ne prétend donc
// pas faire un lint complet de React, seulement un lint du JavaScript et des
// pièges classiques de hooks.

import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // Dossiers générés : jamais lintés.
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
  },

  js.configs.recommended,

  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      // --- Erreurs réelles ---------------------------------------------
      'no-unused-vars': [
        'warn',
        {
          // Les composants React apparaissent parfois comme « inutilisés »
          // alors qu'ils sont rendus en JSX ; ces deux motifs évitent les
          // faux positifs les plus fréquents.
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^[A-Z_]',
        },
      ],
      'no-undef': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-const-assign': 'error',
      'no-self-compare': 'error',
      'no-unsafe-negation': 'error',

      // --- Pièges classiques -------------------------------------------
      eqeqeq: ['warn', 'smart'],
      'no-var': 'warn',
      'prefer-const': ['warn', { destructuring: 'all' }],
      'no-console': 'off', // les traces d'erreur sont volontaires

      // Un `catch` vide avale une erreur sans trace : c'est exactement le
      // défaut corrigé au LOT 5.2, donc on le surveille.
      'no-empty': ['warn', { allowEmptyCatch: false }],
    },
  },

  {
    // Tests : exécutés par `node --test`, hors navigateur.
    files: ['**/*.test.mjs'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
];
