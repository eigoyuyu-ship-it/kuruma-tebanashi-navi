// Post-build guard: no draft article may appear in the built output or in
// any sitemap. Added 2026-12-14 after the draft template sample
// (/articles/template-sample/) was found live and listed in the sitemap.
// Runs as `postbuild`, so a leak fails the build and blocks the deploy.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const contentDir = join(root, 'src/content/articles');
const distDir = join(root, 'dist');

const draftSlugs = [];
for (const file of readdirSync(contentDir)) {
  if (!file.endsWith('.md')) continue;
  const text = readFileSync(join(contentDir, file), 'utf8');
  const frontmatter = text.split('---')[1] ?? '';
  if (/^draft:\s*true\s*$/m.test(frontmatter)) {
    draftSlugs.push(file.replace(/\.md$/, ''));
  }
}

if (draftSlugs.length === 0) {
  console.log('[check-public-surface] no draft articles; nothing to guard.');
  process.exit(0);
}

const sitemapFiles = existsSync(distDir)
  ? readdirSync(distDir).filter((f) => f.startsWith('sitemap') && f.endsWith('.xml'))
  : [];
const sitemapText = sitemapFiles
  .map((f) => readFileSync(join(distDir, f), 'utf8'))
  .join('\n');

const problems = [];
for (const slug of draftSlugs) {
  if (existsSync(join(distDir, 'articles', slug, 'index.html'))) {
    problems.push(`draft page was built: /articles/${slug}/`);
  }
  if (sitemapText.includes(`/articles/${slug}/`)) {
    problems.push(`draft page is listed in the sitemap: /articles/${slug}/`);
  }
}

if (problems.length > 0) {
  console.error('[check-public-surface] FAILED:');
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
console.log(
  `[check-public-surface] OK: ${draftSlugs.length} draft(s) absent from build and sitemap.`,
);
