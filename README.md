# Лошница · Жизнь рядом

Независимый локальный портал Лошницы.

## Технологии и размещение
- **Хостинг:** Cloudflare Pages
- **Адрес:** https://loshnica.pages.dev
- **Исходный код:** GitHub, репозиторий `evgeniyklimko/loshnica-portal`
- **Сборка:** Eleventy 3
- **Команда сборки:** `npm run build`
- **Каталог результата:** `_site`
- **Node.js:** 22
- **Ветка production:** `main`

Cloudflare Pages автоматически собирает сайт после изменений в `main`. Старый отдельный Worker не является хостингом сайта и не участвует в текущей сборке.

## Редакторская панель
Адрес панели: https://loshnica.pages.dev/admin/

CMS: Decap CMS с backend Decap Turbo + GitHub. Для публикаций включён editorial workflow: материал сначала проходит редакторский процесс, а production-сайт обновляется после попадания изменений в `main`.

Медиафайлы сохраняются в `assets/uploads`.

## Важные ограничения
- Новый портал пока закрыт Cloudflare Access и предназначен для владельца.
- GitHub-репозиторий пока остаётся публичным. Перед переводом в Private нужно проверить доступ установленных приложений Cloudflare Pages и Decap Turbo.
- Старый WordPress https://loshnica.wordpress.com/ остаётся резервной версией до отдельного решения владельца.
- Никакие публикации автоматически в Telegram не отправляются.
