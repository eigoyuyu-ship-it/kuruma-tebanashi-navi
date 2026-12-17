// Post-build guards for the public surface. Runs as `postbuild`, so a leak
// fails the build and blocks the deploy.
//
// Guard 1 (added 2026-12-14): no draft article may appear in the built
// output or in any sitemap. Added after the draft template sample
// (/articles/template-sample/) was found live and listed in the sitemap.
//
// Guard 2 (added 2026-12-16): personal-information guard. The operator's
// real location/name must never appear on the public surface (examples,
// verification leftovers, editorial text). The forbidden words are config
// below so other sites can reuse this script by editing the list.
// Allowance: 香芝市 is also the name of a real municipality in the national
// window-DB ledger (all 1,741 municipalities are listed equally from
// official sources). Its appearance as a ledger data row — on a prefecture
// hub page, on an office page's jurisdiction list, or inside the search
// index JSON — is public geographic data, not operator information, so
// only those paths are allowed for the geographic words. 五位堂 and 堤雄一
// have no legitimate use anywhere and are never allowed.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const contentDir = join(root, 'src/content/articles');
const distDir = join(root, 'dist');

const problems = [];

// ---- Guard 1: drafts -------------------------------------------------------
const draftSlugs = [];
for (const file of readdirSync(contentDir)) {
  if (!file.endsWith('.md')) continue;
  const text = readFileSync(join(contentDir, file), 'utf8');
  const frontmatter = text.split('---')[1] ?? '';
  if (/^draft:\s*true\s*$/m.test(frontmatter)) {
    draftSlugs.push(file.replace(/\.md$/, ''));
  }
}

const sitemapFiles = existsSync(distDir)
  ? readdirSync(distDir).filter((f) => f.startsWith('sitemap') && f.endsWith('.xml'))
  : [];
const sitemapText = sitemapFiles
  .map((f) => readFileSync(join(distDir, f), 'utf8'))
  .join('\n');

for (const slug of draftSlugs) {
  if (existsSync(join(distDir, 'articles', slug, 'index.html'))) {
    problems.push(`draft page was built: /articles/${slug}/`);
  }
  if (sitemapText.includes(`/articles/${slug}/`)) {
    problems.push(`draft page is listed in the sitemap: /articles/${slug}/`);
  }
}

// ---- Guard 2: personal information -----------------------------------------
const PERSONAL_INFO_FORBIDDEN = ['香芝市', '香芝', '五位堂', '堤雄一'];
// Words that may appear as national-ledger data rows on the paths below.
const LEDGER_WORDS = ['香芝市', '香芝'];
const LEDGER_PATHS = [
  /^madoguchi\/[^/]+\/index\.html$/, // prefecture hub: full municipality list
  /^madoguchi\/office\/[^/]+\/index\.html$/, // office page: jurisdiction list
];
const SCAN_EXTENSIONS = ['.html', '.xml', '.json', '.txt', '.js'];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (SCAN_EXTENSIONS.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}

if (existsSync(distDir)) {
  for (const file of walk(distDir)) {
    const rel = relative(distDir, file);
    let text = readFileSync(file, 'utf8');
    // The window-DB hub embeds the full municipality search index as JSON;
    // strip that data block so only the page's own text is scanned there.
    if (rel === 'madoguchi/index.html') {
      text = text.replace(
        /<script type="application\/json" id="madoguchi-index">[\s\S]*?<\/script>/,
        '',
      );
    }
    for (const word of PERSONAL_INFO_FORBIDDEN) {
      if (!text.includes(word)) continue;
      const allowed =
        LEDGER_WORDS.includes(word) && LEDGER_PATHS.some((re) => re.test(rel));
      if (!allowed) {
        problems.push(`personal-information word "${word}" found in dist/${rel}`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error('[check-public-surface] FAILED:');
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
console.log(
  `[check-public-surface] OK: ${draftSlugs.length} draft(s) absent from build and sitemap; no personal-information words on the public surface.`,
);
