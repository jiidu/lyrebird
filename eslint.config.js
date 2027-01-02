import js from '@eslint/js';
import globals from 'globals';

/* only rules that find mistakes: the layout is Prettier's */
export default [
  { ignores: ['dist/', '.claude/'] },
  js.configs.recommended,
  /* { channel, ...note } leaves the channel out on purpose */
  { rules: { 'no-unused-vars': ['error', { ignoreRestSiblings: true }] } },
  { files: ['src/**', 'demo/**'], languageOptions: { globals: globals.browser } },
  /* the browser tests also have functions that run in the page */
  {
    files: ['tests/**', 'tools/**', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
];
