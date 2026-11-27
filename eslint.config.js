// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Metro does not tree-shake: the package root ships ~2,100 icons. Icons come from the per-file re-exports.
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['src/shared/ui/icons.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              message: "Import icons from '@/shared/ui/icons' (add the icon there) so the bundle only carries the icons in use.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
]);
