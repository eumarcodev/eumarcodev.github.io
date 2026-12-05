# Low Latency Garage

Source of [lowlatencygarage.dev](https://lowlatencygarage.dev), the blog of Marco (eumarcodev): studies and write-ups about games, streaming, low-latency capture and open-source projects. Built with [Astro](https://astro.build), plain CSS and no client-side framework. English by default (`/`), Brazilian Portuguese under `/pt-br/`.

## Commands

```sh
npm install      # install dependencies
npm run dev      # dev server at http://localhost:4321
npm run build    # production build into ./dist
npm run preview  # serve the production build locally
```

Requires Node 22+. Pushes to `master` are built and deployed to GitHub Pages by `.github/workflows/deploy.yml`.

## Adding a post

Posts are Markdown files in the `blog` content collection, one folder per locale:

- English: `src/content/blog/en/my-post.md`
- Portuguese (Brazil): `src/content/blog/pt-br/meu-post.md`

Front matter (see `src/content.config.ts`):

```md
---
title: "My post"
description: "One sentence for search results and link previews."
pubDate: 2026-01-31
updatedDate: 2026-02-02 # optional
tags: ["latency", "capture"]
draft: false
---
```

The UI strings live in `src/i18n/ui.ts`; add new strings to both languages there.

## Fonts

JetBrains Mono Nerd Font (Regular and Bold), subset to woff2 and self-hosted in `public/fonts/` under the SIL OFL (`OFL.txt`).
