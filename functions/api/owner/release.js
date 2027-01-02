import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { isSameOrigin } from "../../_lib/rides.js";

const REPOSITORY = "evgeniyklimko/loshnica-portal";
const WORKFLOW = "promote-production.yml";

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);

  const admin = await getSessionUser(request, env);
  if (!admin) return json({ error: "authentication_required" }, 401);
  if (!env.ADMIN_TELEGRAM_SUBJECT || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) {
    return json({ error: "forbidden" }, 403);
  }

  if (!env.GITHUB_RELEASE_TOKEN) {
    return json({ error: "release_not_configured", message: "Одноразовая настройка выпуска ещё не завершена." }, 503);
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPOSITORY}/actions/workflows/${WORKFLOW}/dispatches`,
      {
        method: "POST",
        headers: {
          "Accept": "application/vnd.github+json",
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.GITHUB_RELEASE_TOKEN}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "Loshnica-Owner-Release"
        },
        body: JSON.stringify({ ref: "main" })
      }
    );

    if (response.status !== 204) {
      const detail = await response.text().catch(() => "");
      return json({
        error: "github_dispatch_failed",
        message: "GitHub не принял команду запуска.",
        status: response.status,
        detail: detail.slice(0, 500)
      }, 502);
    }

    return json({
      ok: true,
      message: "Команда передана. Проверки начнутся автоматически.",
      actions_url: `https://github.com/${REPOSITORY}/actions/workflows/${WORKFLOW}`
    }, 202);
  } catch {
    return json({ error: "release_unavailable", message: "Не удалось связаться с GitHub. Основной сайт не изменён." }, 502);
  }
}
