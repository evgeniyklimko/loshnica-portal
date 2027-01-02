# Однонажатный выпуск в Production

Кнопка в меню «Ещё» отправляет защищённый запрос из Cloudflare Pages Function в GitHub Actions. Для этого нужен отдельный GitHub fine-grained personal access token. Токен не хранится в репозитории и не передаётся браузеру.

## Одноразовая настройка

1. В GitHub открой Settings → Developer settings → Personal access tokens → Fine-grained tokens.
2. Создай токен только для репозитория `evgeniyklimko/loshnica-portal`.
3. В Repository permissions выдай **Actions: Read and write**. Другие права не нужны: слияние выполняется отдельным workflow с ограниченным `GITHUB_TOKEN`.
4. В Cloudflare открой Workers & Pages → Pages → `loshnica` → Settings → Variables and Secrets.
5. Добавь зашифрованный Secret с именем `GITHUB_RELEASE_TOKEN` и значением созданного токена.
6. Добавь секрет в окружения **Preview** и **Production**. Кнопка доступна владельцу на обоих доменах.
7. Запусти повторный Preview deployment и дождись его успешного завершения.

Не добавляй токен в GitHub-файлы, код, Notion или сообщения. Если токен отозван или истёк, замени секрет в Cloudflare и повтори deployment.

## Что происходит после нажатия

- Pages Function проверяет same-origin запрос, Telegram-сессию и точный идентификатор владельца.
- Function вызывает только workflow `promote-production.yml` в репозитории `evgeniyklimko/loshnica-portal`, ref `main`.
- Workflow берёт только `sandbox/integration`, повторяет проверки и сборку, сверяет SHA ветки до и после тестов.
- PR в `main` создаётся или переиспользуется и объединяется только после успешных проверок.
- При ошибке, конфликте или изменении ветки перенос останавливается.
- D1, KV и пользовательские данные песочницы не копируются.

Один клик является подтверждением выпуска текущей версии песочницы. Отдельная форма GitHub и контрольная фраза больше не нужны.
