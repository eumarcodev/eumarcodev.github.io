export const locales = ['pt-br', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'pt-br';

/** BCP 47 tags used for <html lang>, hreflang and Open Graph. */
export const htmlLang: Record<Locale, string> = {
  'pt-br': 'pt-BR',
  en: 'en',
};

export const ogLocale: Record<Locale, string> = {
  'pt-br': 'pt_BR',
  en: 'en_US',
};

const ptBr = {
  'site.name': 'Low Latency Garage',
  'site.description':
    'Uma garagem para quem perde o sono por causa de milissegundos: estudos e relatos sobre streaming de jogos, captura e baixa latência, medidos em hardware de verdade.',

  'nav.language': 'Idioma',
  'nav.switchTo': 'Mudar para português do Brasil',
  'nav.switchToLabel': 'PT',
  'nav.main': 'Navegação principal',
  'nav.posts': 'posts',
  'nav.about': 'sobre',

  'home.windowTitle': 'marco@eumarcodev: ~/lowlatencygarage',
  'home.prompt.cmd': './garage --boot',
  'home.log.coffee': 'buscando café ........ ok',
  'home.log.opinions': 'compilando opiniões fortes sobre frame pacing',
  'home.log.posts': 'posts no ar: {n} (frametime: excelente)',
  'home.about':
    'Estudos e relatos sobre streaming de jogos, captura e baixa latência, com números medidos em hardware de verdade (AMD incluída). Português primeiro, inglês também.',
  'home.ls.cmd': 'ls -lt posts/',
  'home.ls.empty': 'total 0 (o primeiro post ainda está no forno)',
  'home.tags.cmd': 'ls tags/',

  'post.cmd': 'cat posts/{slug}.md',
  'post.published': 'publicado em',
  'post.updated': 'atualizado em',
  'post.tags': 'tags',
  'post.back': 'cd .. (voltar para os posts)',

  'tag.cmd': 'grep -l "#{tag}" posts/*',
  'tag.title': 'Posts com a tag #{tag}',
  'tag.description': 'Todos os posts da Low Latency Garage com a tag #{tag}.',
  'tag.count': '{n} post(s)',

  'about.cmd': 'whoami',

  'footer.made': 'Feito com Astro, café e frame pacing duvidoso.',
  'footer.source': 'Código-fonte',

  'notFound.title': '404: página não encontrada',
  'notFound.description': 'Esta página perdeu um frame e nunca mais voltou.',
  'notFound.cmd': 'cat ./esta-pagina',
  'notFound.error': 'cat: ./esta-pagina: Arquivo ou diretório inexistente',
  'notFound.joke': 'Latência: infinita. Perda de pacotes: 100%. Procuramos até no cache.',
  'notFound.home': 'cd ~ (voltar para a garagem)',
} as const;

export type UiKey = keyof typeof ptBr;

const en: Record<UiKey, string> = {
  'site.name': 'Low Latency Garage',
  'site.description':
    'A garage for people who lose sleep over milliseconds: studies and write-ups about game streaming, capture and low latency, measured on real hardware.',

  'nav.language': 'Language',
  'nav.switchTo': 'Switch to English',
  'nav.switchToLabel': 'EN',
  'nav.main': 'Main navigation',
  'nav.posts': 'posts',
  'nav.about': 'about',

  'home.windowTitle': 'marco@eumarcodev: ~/lowlatencygarage',
  'home.prompt.cmd': './garage --boot',
  'home.log.coffee': 'fetching coffee ........ done',
  'home.log.opinions': 'compiling strong opinions about frame pacing',
  'home.log.posts': 'posts online: {n} (frametime: excellent)',
  'home.about':
    'Studies and write-ups about game streaming, capture and low latency, with numbers measured on real hardware (AMD included). Portuguese first, English too.',
  'home.ls.cmd': 'ls -lt posts/',
  'home.ls.empty': 'total 0 (the first post is still in the oven)',
  'home.tags.cmd': 'ls tags/',

  'post.cmd': 'cat posts/{slug}.md',
  'post.published': 'published',
  'post.updated': 'updated',
  'post.tags': 'tags',
  'post.back': 'cd .. (back to the posts)',

  'tag.cmd': 'grep -l "#{tag}" posts/*',
  'tag.title': 'Posts tagged #{tag}',
  'tag.description': 'Every Low Latency Garage post tagged #{tag}.',
  'tag.count': '{n} post(s)',

  'about.cmd': 'whoami',

  'footer.made': 'Built with Astro, coffee and questionable frame pacing.',
  'footer.source': 'Source',

  'notFound.title': '404: page not found',
  'notFound.description': 'This page dropped a frame and never came back.',
  'notFound.cmd': 'cat ./this-page',
  'notFound.error': 'cat: ./this-page: No such file or directory',
  'notFound.joke': 'Latency: infinite. Packet loss: 100%. We looked everywhere, even in the cache.',
  'notFound.home': 'cd ~ (back to the garage)',
};

const dictionaries: Record<Locale, Record<UiKey, string>> = {
  'pt-br': ptBr,
  en,
};

/**
 * Returns a typed translation function bound to a locale.
 * Placeholders such as {n} or {slug} are filled from `vars`.
 */
export function useTranslations(locale: Locale) {
  return function t(key: UiKey, vars: Record<string, string | number> = {}): string {
    const s = dictionaries[locale][key] ?? dictionaries[defaultLocale][key];
    return s.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
  };
}

export function isLocale(value: string | undefined): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

/** Date as shown in `ls -l` style listings: 2026-12-05. */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Long, localized date for post headers. */
export function longDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(htmlLang[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
