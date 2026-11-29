import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://sastek.org',
  output: 'static',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/cekilis'),
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
