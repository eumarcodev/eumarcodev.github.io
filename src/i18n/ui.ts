export const locales = ['en', 'pt-br'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

/** BCP 47 tags used for <html lang>, hreflang and Open Graph. */
export const htmlLang: Record<Locale, string> = {
  en: 'en',
  'pt-br': 'pt-BR',
};

export const ogLocale: Record<Locale, string> = {
  en: 'en_US',
  'pt-br': 'pt_BR',
};

const en = {
  'site.name': 'Low Latency Garage',
  'site.description':
    'A garage for latency obsessives: studies and write-ups about games, streaming, low-latency capture and my open-source repos. Currently under construction.',
  'site.tagline': 'Tinkering with milliseconds so you do not have to.',

  'nav.language': 'Language',
  'nav.switchTo': 'Switch to English',
  'nav.switchToLabel': 'EN',

  'home.windowTitle': 'marco@eumarcodev: ~/lowlatencygarage',
  'home.prompt.cmd': './build-blog --release',
  'home.log.coffee': 'fetching coffee ........ done',
  'home.log.opinions': 'compiling strong opinions about frame pacing',
  'home.log.posts': 'posts rendered: 0 (frametime: excellent)',
  'home.log.writing': 'writing posts',
  'home.log.stuck': 'stuck at 99% (the last 1% is always the slowest)',
  'home.log.eta': 'ETA: lower than my input lag, hopefully',
  'home.heading': 'Under construction',
  'home.about':
    'A garage for people who lose sleep over milliseconds. Coming soon: studies and write-ups of my open-source repos (Helios, Selene, lowlat-capture, PushFPS, Veyra-NRVideo, pyrowave and moonlight-common-c), plus whatever else in games, streaming and capture makes a few ms ruin my day.',
  'home.github': 'Meanwhile, the code lives on GitHub',

  'footer.made': 'Built with Astro, coffee and questionable frame pacing.',
  'footer.source': 'Source',

  'notFound.title': '404: page not found',
  'notFound.description': 'This page dropped a frame and never came back.',
  'notFound.cmd': 'cat ./this-page',
  'notFound.error': 'cat: ./this-page: No such file or directory',
  'notFound.joke': 'Latency: infinite. Packet loss: 100%. We looked everywhere, even in the cache.',
  'notFound.home': 'cd ~ (back to the garage)',
} as const;

export type UiKey = keyof typeof en;

const ptBr: Record<UiKey, string> = {
  'site.name': 'Low Latency Garage',
  'site.description':
    'Uma garagem para quem tem TOC com latência: estudos e relatos sobre jogos, streaming, captura de baixa latência e meus repositórios open source. Em construção.',
  'site.tagline': 'Mexendo com milissegundos para você não precisar.',

  'nav.language': 'Idioma',
  'nav.switchTo': 'Mudar para português do Brasil',
  'nav.switchToLabel': 'PT',

  'home.windowTitle': 'marco@eumarcodev: ~/lowlatencygarage',
  'home.prompt.cmd': './build-blog --release',
  'home.log.coffee': 'buscando café ........ ok',
  'home.log.opinions': 'compilando opiniões fortes sobre frame pacing',
  'home.log.posts': 'posts renderizados: 0 (frametime: excelente)',
  'home.log.writing': 'escrevendo posts',
  'home.log.stuck': 'travado em 99% (o último 1% é sempre o mais lento)',
  'home.log.eta': 'ETA: menos que o meu input lag, com sorte',
  'home.heading': 'Em construção',
  'home.about':
    'Uma garagem para quem perde o sono por causa de milissegundos. Em breve: estudos e relatos dos meus repositórios open source (Helios, Selene, lowlat-capture, PushFPS, Veyra-NRVideo, pyrowave e moonlight-common-c), além de tudo que em jogos, streaming e captura faz alguns ms estragarem o meu dia.',
  'home.github': 'Enquanto isso, o código mora no GitHub',

  'footer.made': 'Feito com Astro, café e frame pacing duvidoso.',
  'footer.source': 'Código-fonte',

  'notFound.title': '404: página não encontrada',
  'notFound.description': 'Esta página perdeu um frame e nunca mais voltou.',
  'notFound.cmd': 'cat ./esta-pagina',
  'notFound.error': 'cat: ./esta-pagina: Arquivo ou diretório inexistente',
  'notFound.joke': 'Latência: infinita. Perda de pacotes: 100%. Procuramos até no cache.',
  'notFound.home': 'cd ~ (voltar para a garagem)',
};

const dictionaries: Record<Locale, Record<UiKey, string>> = {
  en,
  'pt-br': ptBr,
};

/** Returns a typed translation function bound to a locale. */
export function useTranslations(locale: Locale) {
  return function t(key: UiKey): string {
    return dictionaries[locale][key] ?? dictionaries[defaultLocale][key];
  };
}

export function isLocale(value: string | undefined): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}
