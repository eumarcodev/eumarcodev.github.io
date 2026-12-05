// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://lowlatencygarage.dev',
  trailingSlash: 'always',
  markdown: {
    // Mermaid blocks stay as plain <pre><code class="language-mermaid">;
    // src/components/Mermaid.astro turns them into SVG in the browser.
    syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid'] },
  },
  i18n: {
    defaultLocale: 'pt-br',
    locales: ['pt-br', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  integrations: [
    sitemap({
      filter: (page) => !page.endsWith('/404/'),
      i18n: {
        defaultLocale: 'pt-br',
        locales: {
          en: 'en',
          'pt-br': 'pt-BR',
        },
      },
    }),
  ],
});
