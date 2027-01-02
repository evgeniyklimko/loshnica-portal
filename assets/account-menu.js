(() => {
  const host = document.getElementById("header-account");
  if (!host) return;

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const initials = name => (String(name || "Лошница").trim().split(" ").filter(Boolean).slice(0, 2).map(part => part[0] || "").join("").toLocaleUpperCase("ru-RU") || "Л");
  const avatar = user => {
    const wrap = make("span", "account-nav-avatar");
    wrap.setAttribute("aria-hidden", "true");
    const fallback = make("span", "", initials(user.display_name));
    wrap.append(fallback);
    const avatarUrl = (() => {
      if (typeof user.avatar_url !== "string" || user.avatar_url.length > 2048) return null;
      try {
        const url = new URL(user.avatar_url);
        const host = url.hostname.toLowerCase();
        if (url.protocol !== "https:") return null;
        if (host.endsWith(".telesco.pe") && url.pathname.startsWith("/file/")) return url.toString();
        if (host === "t.me" && url.pathname.startsWith("/i/userpic/")) return url.toString();
      } catch {}
      return null;
    })();
    if (avatarUrl) {
      const img = document.createElement("img");
      img.alt = "";
      img.onload = () => fallback.remove();
      img.onerror = () => img.remove();
      img.src = avatarUrl;
      wrap.append(img);
    }
    return wrap;
  };
  const addLink = (list, href, label) => {
    const link = make("a", "", label);
    link.href = href;
    list.append(link);
  };
  const showLogin = message => {
    host.replaceChildren();
    const link = make("a", "account-nav-login", message || "Войти");
    link.href = "/api/auth/telegram/start";
    link.setAttribute("aria-label", "Войти через Telegram");
    const icon = make("span", "nav-tile-icon");
    const image = document.createElement("img"); image.src = "/assets/icons/user.svg"; image.alt = ""; image.width = 24; image.height = 24;
    icon.append(image);
    link.replaceChildren(icon, make("span", "account-nav-button-label", message === "Вход недоступен" ? "Недоступен" : "Войти"));
    host.append(link);
    host.dataset.state = "signed-out";
  };
  const showUnavailable = () => {
    host.replaceChildren();
    const link = make("a", "account-nav-login", "Аккаунт");
    link.href = "/account/";
    link.setAttribute("aria-label", "Проверить состояние личного кабинета");
    const icon = make("span", "nav-tile-icon"); const image = document.createElement("img"); image.src = "/assets/icons/user.svg"; image.alt = ""; image.width = 24; image.height = 24; icon.append(image);
    link.replaceChildren(icon, make("span", "account-nav-button-label", "Кабинет"));
    host.append(link);
    host.dataset.state = "unavailable";
  };

  async function loadAccount() {
    try {
      const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || data.authenticated === false) {
        showLogin(data.login_configured === false ? "Вход недоступен" : "Войти");
        return;
      }
      if (!response.ok || data.authenticated !== true || !data.user) {
        showUnavailable();
        return;
      }
      const user = data.user;
      host.replaceChildren();
      const details = make("details", "account-nav-details");
      const summary = make("summary", "account-nav-trigger");
      summary.setAttribute("aria-label", "Аккаунт: " + (user.display_name || "пользователь"));
      const avatarTile = make("span", "nav-tile-icon account-nav-icon");
      avatarTile.append(avatar(user));
      summary.append(avatarTile, make("span", "account-nav-button-label", user.display_name || "Кабинет"), make("span", "account-nav-chevron", "⌄"), make("span", "account-nav-status"));
      details.append(summary);

      const panel = make("div", "account-nav-panel");
      panel.setAttribute("aria-label", "Меню пользователя");
      const identity = make("a", "account-nav-identity account-nav-identity-link");
      identity.href = "/account/";
      identity.setAttribute("aria-label", "Открыть личный кабинет пользователя");
      identity.append(avatar(user));
      const copy = make("div", "account-nav-identity-copy");
      copy.append(make("strong", "", user.display_name || "Пользователь"));
      copy.append(make("small", "", user.telegram_username ? "@" + user.telegram_username : (user.badge || user.participant_type || "Участник")));
      copy.append(make("span", "account-nav-identity-action", "Личный кабинет"));
      identity.append(copy);
      panel.append(identity, make("p", "account-nav-online", "Вы вошли через Telegram"));
      const links = make("nav", "account-nav-links");
      links.setAttribute("aria-label", "Действия аккаунта");
      addLink(links, "/account/#materials-list", "Мои публикации");
      addLink(links, "/notifications/", "Уведомления");
      if (user.site_admin) addLink(links, "/owner/", "Админ-панель");
      if (user.community_moderator) addLink(links, "/moderator/", "Модерация сообщества");
      const logout = make("button", "account-nav-logout", "Выйти из аккаунта");
      logout.type = "button";
      logout.addEventListener("click", async () => {
        logout.disabled = true;
        logout.textContent = "Завершаем сеанс…";
        try {
          const result = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" } });
          if (!result.ok) throw new Error("logout_failed");
          location.reload();
        } catch {
          logout.disabled = false;
          logout.textContent = "Не удалось выйти. Повторить";
        }
      });
      links.append(logout);
      panel.append(links);
      details.append(panel);
      details.addEventListener("toggle", () => {
        document.querySelector(".header")?.classList.toggle("account-panel-open", details.open);
      });
      details.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          details.open = false;
          window.setTimeout(() => summary.focus(), 0);
        }
      });
      document.addEventListener("click", event => {
        if (!details.contains(event.target)) details.open = false;
      });
      host.append(details);
      host.dataset.state = "signed-in";
    } catch {
      showUnavailable();
    }
  }

  loadAccount();
})();
