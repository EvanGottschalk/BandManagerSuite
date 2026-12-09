import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// Config Paradigm enforcement (CLAUDE.md rule 1): UI code must not hardcode
// colors, URLs, or user-facing text. Those belong in config/*.ts.
const CONFIG_PARADIGM_MESSAGE = 'Config Paradigm: move this value into config/*.ts and import it.';

const configParadigmRules = {
  'no-restricted-syntax': [
    'error',
    {
      // Hex colors: '#fff', '#0A0A0A', '#0a0a0a80'
      selector: 'Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
      message: `${CONFIG_PARADIGM_MESSAGE} (colors → config/theme.ts)`,
    },
    {
      // Tailwind arbitrary hex colors inside class strings: 'bg-[#123456]'
      selector: 'Literal[value=/\\[#[0-9a-fA-F]{3,8}\\]/]',
      message: `${CONFIG_PARADIGM_MESSAGE} (colors → config/theme.ts)`,
    },
    {
      selector: 'Literal[value=/^(?:rgb|rgba|hsl|hsla)\\(/]',
      message: `${CONFIG_PARADIGM_MESSAGE} (colors → config/theme.ts)`,
    },
    {
      selector: 'Literal[value=/^https?:\\/\\//]',
      message: `${CONFIG_PARADIGM_MESSAGE} (URLs → config/external_links.ts or another config file)`,
    },
    {
      selector: 'TemplateElement[value.raw=/https?:\\/\\//]',
      message: `${CONFIG_PARADIGM_MESSAGE} (URLs → config/external_links.ts or another config file)`,
    },
  ],
  // Raw text between JSX tags, e.g. <p>Hello</p>. Put strings in config/copy.ts.
  'react/jsx-no-literals': ['error', { noStrings: false, ignoreProps: true }],
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/components/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}'],
    rules: configParadigmRules,
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'src/generated/**',
    'config/EXAMPLE - *.ts',
  ]),
]);
