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
        const hostName = url.hostname.toLowerCase();
        if (url.protocol !== "https:") return null;
        if (hostName.endsWith(".telesco.pe") && url.pathname.startsWith("/file/")) return url.toString();
        if (hostName === "t.me" && url.pathname.startsWith("/i/userpic/")) return url.toString();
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
    return link;
  };

  function mountAccount({ user = null, guest = false, unavailable = false } = {}) {
    host.replaceChildren();
    const details = make("details", "account-nav-details");
    const summary = make("summary", "account-nav-trigger nav-tile");
    summary.setAttribute("aria-label", user ? "Аккаунт: " + (user.display_name || "пользователь") : "Открыть меню пользователя");
    const icon = make("span", "nav-tile-icon account-nav-icon");
    if (user) icon.append(avatar(user));
    else {
      const image = document.createElement("img");
      image.src = "/assets/icons/user.svg";
      image.alt = "";
      image.width = 32;
      image.height = 32;
      icon.append(image);
    }
    summary.append(icon, make("span", "nav-tile-label", "Кабинет"));
    if (user) summary.append(make("span", "account-nav-status"));
    details.append(summary);

    const panel = make("div", "account-nav-panel");
    panel.setAttribute("aria-label", "Информация пользователя");
    panel.setAttribute("popover", "manual");
    if (user) {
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
      host.dataset.state = "signed-in";
    } else if (guest) {
      panel.append(make("strong", "account-panel-title", "Добро пожаловать в Лошницу"));
      panel.append(make("p", "account-nav-online", "Войдите через Telegram, чтобы открыть личный кабинет, публиковать материалы и получать уведомления."));
      addLink(panel, "/api/auth/telegram/start", "Войти через Telegram");
      host.dataset.state = "signed-out";
    } else {
      panel.append(make("strong", "account-panel-title", "Личный кабинет"));
      panel.append(make("p", "account-nav-online", unavailable ? "Не удалось получить данные аккаунта. Попробуйте открыть кабинет ещё раз." : "Состояние аккаунта пока недоступно."));
      addLink(panel, "/account/", "Открыть личный кабинет");
      host.dataset.state = "unavailable";
    }

    details.append(panel);
    let idleTimer = 0;
    const closePanel = () => {
      window.clearTimeout(idleTimer);
      if (details.open) details.open = false;
      if (panel.matches(":popover-open")) panel.hidePopover();
      panel.classList.remove("account-panel-fallback-open");
      document.querySelector(".header")?.classList.remove("account-panel-open");
    };
    const positionPanel = () => {
      const rect = summary.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 24);
      panel.style.width = width + "px";
      panel.style.left = "12px";
      panel.style.top = "12px";
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - panel.offsetHeight - 12));
      panel.style.left = left + "px";
      panel.style.top = top + "px";
    };
    const startIdleTimer = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(closePanel, 3000);
    };
    const showPanel = () => {
      positionPanel();
      if (typeof panel.showPopover === "function") {
        try { panel.showPopover(); } catch { panel.classList.add("account-panel-fallback-open"); }
      } else {
        panel.classList.add("account-panel-fallback-open");
      }
      positionPanel();
      document.querySelector(".header")?.classList.add("account-panel-open");
      startIdleTimer();
    };
    details.addEventListener("toggle", () => {
      if (details.open) showPanel();
      else {
        window.clearTimeout(idleTimer);
        if (panel.matches(":popover-open")) panel.hidePopover();
        panel.classList.remove("account-panel-fallback-open");
        document.querySelector(".header")?.classList.remove("account-panel-open");
      }
    });
    ["pointerdown", "keydown", "click", "focusin", "touchstart"].forEach(type => {
      panel.addEventListener(type, startIdleTimer, { passive: type === "touchstart" });
    });
    document.addEventListener("click", event => {
      if (details.open && !details.contains(event.target)) closePanel();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && details.open) {
        closePanel();
        summary.focus();
      }
    });
    window.addEventListener("resize", () => { if (details.open) positionPanel(); }, { passive: true });
    host.append(details);
  }

  async function loadAccount() {
    try {
      const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || data.authenticated === false) {
        mountAccount({ guest: true });
        return;
      }
      if (!response.ok || data.authenticated !== true || !data.user) {
        mountAccount({ unavailable: true });
        return;
      }
      mountAccount({ user: data.user });
    } catch {
      mountAccount({ unavailable: true });
    }
  }

  loadAccount();
})();
