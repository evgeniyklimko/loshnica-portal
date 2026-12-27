# Лошница · Жизнь рядом

Независимый локальный портал. Стек: Eleventy, Cloudflare Pages, GitHub, Decap CMS.

## Cloudflare Pages
- Production branch: `main`
- Build command: `npm run build`
- Build output directory: `_site`
- Framework preset: None
- Node.js: 22

## Админка
После настройки Decap Turbo замените `REPLACE_AFTER_SETUP` в `admin/config.yml` на Site ID. Админка: `/admin/`.

Публикации проходят через editorial workflow. Изменения не попадут на основной сайт, пока не будут одобрены и слиты в main владельцем.

Действующий WordPress остаётся резервной версией до завершения проверки новой площадки.


## Cloudflare Pages

The production site is deployed from the `main` branch to Cloudflare Pages.
- Build command: `npm run build`
- Output directory: `_site`
- Node.js: `22`
- Production URL: https://loshnica.pages.dev

The previous Worker deployment is being kept temporarily as a rollback target until the Pages deployment is verified.
