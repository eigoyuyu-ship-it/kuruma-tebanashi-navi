// @ts-check
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { isConfirmedService } from './src/lib/serviceStatus.mjs';

// 条件の確認が済んでいない会社（6項目中5項目未満）の /services/ 個別ページは
// noindex（src/pages/services/[slug].astro）とあわせてサイトマップからも外す。
const services = JSON.parse(
  readFileSync(new URL('./src/data/services.json', import.meta.url), 'utf8'),
);
const unconfirmedPaths = services
  .filter((s) => !isConfirmedService(s))
  .map((s) => `/services/${s.slug}/`);

export default defineConfig({
  site: 'https://kurumauri.com',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) =>
        !unconfirmedPaths.some((p) => new URL(page).pathname === p),
    }),
  ],
});
