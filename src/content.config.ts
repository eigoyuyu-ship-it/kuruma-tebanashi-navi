import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    // Optional shorter H1 for very long titles: the part split off from the
    // title (e.g. a parenthetical supplement) goes to `subtitle`, shown
    // under the H1. `title` itself (SEO / og:title / JSON-LD) is unchanged.
    h1Title: z.string().optional(),
    subtitle: z.string().optional(),
    description: z.string(),
    // Pillars: "廃車手続き" / "税金・還付" / "名義変更・相続" /
    // "免許返納" / "査定・手放し方"
    pillar: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    // Date the facts/conditions in the article were verified against official sources.
    checkedDate: z.coerce.date(),
    draft: z.boolean().default(false),
    // Eyecatch image path under public/ (e.g. "/eyecatch/<slug>.png").
    // Also used as the article's og:image. Generated originals only.
    eyecatch: z.string().optional(),
    // Author name shown in the Article JSON-LD. Defaults to the site
    // editorial name in ArticleLayout when omitted.
    author: z.string().optional(),
    // Conclusion / key numbers shown in a box at the very top of the
    // article (AI-friendly form: conclusion and figures first).
    // One string per line.
    summary: z.array(z.string()).default([]),
    // FAQ entries. When present, they are rendered as a visible FAQ
    // section AND emitted as FAQPage JSON-LD. Omit when there is no FAQ.
    faq: z
      .array(z.object({ q: z.string(), a: z.string() }))
      .default([]),
    // Procedure steps for a visible "手順" section AND HowTo JSON-LD.
    // `name` is a short step title, `text` the instruction. Omit when
    // the article is not a procedure.
    howtoSteps: z
      .array(z.object({ name: z.string(), text: z.string() }))
      .default([]),
    // Sources cited by the article (official pages etc.), rendered as a
    // visible source list at the end of the article.
    sources: z
      .array(z.object({ label: z.string(), url: z.string().url().optional() }))
      .default([]),
    // Short lines shown in the printable one-page procedure sheet.
    sheetSteps: z.array(z.string()).default([]),
    sheetBring: z.array(z.string()).default([]),
  }),
});

export const collections = { articles };
