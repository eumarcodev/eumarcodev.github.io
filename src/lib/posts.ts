import { getCollection, type CollectionEntry } from 'astro:content';
import { locales, type Locale } from '../i18n/ui';

export type Post = CollectionEntry<'blog'>;

/** Locale and slug of an entry whose id is "<locale>/<slug>". */
export function splitId(id: string): { locale: Locale; slug: string } {
  const [locale, ...rest] = id.split('/');
  return { locale: locale as Locale, slug: rest.join('/') };
}

/** Published posts of one locale, newest first. Drafts show up only in `astro dev`. */
export async function getPosts(locale: Locale): Promise<Post[]> {
  const posts = await getCollection(
    'blog',
    (p) => splitId(p.id).locale === locale && (import.meta.env.PROD ? !p.data.draft : true),
  );
  return posts.sort(
    (a, b) =>
      b.data.pubDate.valueOf() - a.data.pubDate.valueOf() || (b.data.order ?? 0) - (a.data.order ?? 0),
  );
}

/** Every tag used in a locale, with how many posts carry it, most used first. */
export function countTags(posts: Post[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const tag of p.data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The locales in which a post with this slug exists (published). */
export async function postLocales(slug: string): Promise<Locale[]> {
  const found: Locale[] = [];
  for (const l of locales) if ((await getPosts(l)).some((p) => splitId(p.id).slug === slug)) found.push(l);
  return found;
}
