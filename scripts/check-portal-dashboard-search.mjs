import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [eleventy, home, news, search, searchIndex, layout, weather, sw, css, jobs, weatherApi] = await Promise.all([
  read(".eleventy.js"), read("src/index.njk"), read("src/news.njk"),
  read("src/search.njk"), read("src/search-index.njk"),
  read("src/_includes/layout.njk"), read("assets/weather.js"),
  read("src/sw.js"), read("assets/site.css"), read("src/jobs.njk"), read("functions/api/weather.js")
]);
assert.ok(eleventy.includes('addCollection("searchable"'), "Searchable collection is required");
assert.ok(eleventy.includes('addCollection("latestPosts"'), "Homepage latest-posts collection is required");
assert.ok(eleventy.includes('addCollection("newsPosts"'), "News must have its own collection");
assert.ok(home.includes("home-feature-shell") && home.includes("home-stats"), "Editorial homepage and compact metrics are required");
assert.ok(news.includes("collections.newsPosts"), "News page must not mix in history and people posts");
assert.ok(search.includes("/search-index.json"), "Search page must load the static index");
assert.ok(search.includes('fetch("/api/community"'), "Search must include published community submissions");
assert.ok(search.includes('fetch("/api/services?q="'), "Search must query the published master-services directory");
assert.ok(searchIndex.includes("collections.searchable"), "Search index must be generated from the collection");
assert.ok(layout.includes('href="/search/"'), "Search must be reachable outside the header");
assert.ok(layout.includes("data-weather-icon"), "Weather icon slot is required");
assert.ok(layout.includes('id="weather-widget" type="button"') && layout.includes('id="weather-dialog"'), "Header weather must open an accessible forecast dialog");
assert.ok(weather.includes('/api/weather?forecast=1') && weather.includes("weather-hour-card") && weather.includes("weather-day-card"), "Weather dialog must render hourly and three-day forecast data");
assert.ok(weatherApi.includes('searchParams.get("forecast")') && weatherApi.includes('forecast_days: "4"'), "Weather API must provide today and the next three forecast days");
const states = ["sunny", "cloudy", "rain", "storm", "snow", "sleet", "fog", "night"];
for (const state of states) {
  assert.ok(weather.includes(state), "Weather script must support " + state);
  const icon = await read("assets/weather/" + state + ".svg");
  assert.match(icon, /<svg[\s>]/i, state + " icon must be valid SVG markup");
  assert.ok(sw.includes("/assets/weather/" + state + ".svg"), "Service Worker must precache " + state);
}
assert.ok(css.includes(".dashboard-welcome") && css.includes(".search-page-form"), "Dashboard and search styles are required");
assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, "CSS braces must be balanced");
assert.ok(search.includes("search-category") && search.includes("search-sort"), "Search category and sort filters are required");
assert.ok(search.includes("search-pagination") && search.includes("function renderPagination") && search.includes("pageSize = 12"), "Search results must use accessible pagination");
assert.ok(search.includes('url.searchParams.set("page"'), "Search page number must be shareable in the URL");
assert.ok(search.includes("aria-live") && search.includes("history.replaceState"), "Search status and shareable filter URL are required");
assert.ok(eleventy.includes('date: item.date instanceof Date'), "Search index must include publication dates for sorting");
assert.ok(css.includes(".search-page-filters") && css.includes("min-height:44px"), "Search filters must be touch-friendly");
assert.ok(sw.includes('/assets/apple-touch-icon.png') && sw.includes('"v71"'), "Service Worker must cache the iOS app icon and refresh its shell");
assert.ok(css.includes('grid-template-columns:repeat(4,minmax(0,1fr))') && css.includes('min-height:58px!important'), "Mobile header must provide four primary navigation tiles alongside the account masthead tile");
assert.ok(css.includes('grid-template-areas:"brand nav weather"') && css.includes('grid-template-columns:repeat(5,minmax(0,1fr))') && css.includes('width:32px!important;height:32px!important'), "Account masthead placement and 1.5x navigation icons must be responsive");
assert.ok(css.includes("Tablet portrait masthead") && css.includes("@media(min-width:761px) and (max-width:980px)") && css.includes("max-width:112px!important"), "Tablet portrait header must keep navigation tiles balanced and capped");
assert.ok(layout.includes('class="nav-tile-label">Объявы</span>') && css.includes('.nav-tile[href="/announcements/"] .nav-tile-label') && css.includes('text-overflow:clip!important'), "Narrow-phone announcements label must wrap instead of truncating");
assert.ok(css.includes("padding:4px 2px!important") && css.includes("gap:3px!important"), "Wrapped announcements label must fit within the narrow touch target");


assert.ok(css.includes('max-height:min(420px,calc(100dvh - 150px))!important') && css.includes('overflow-y:auto!important'), "Mobile More menu must remain scrollable on short screens");
assert.ok(css.includes('.nav-more>.nav-more-trigger.nav-tile:focus-visible') && css.includes('.nav-more-menu a{min-height:44px}'), "Mobile More menu must provide visible keyboard focus and 44px touch targets");
assert.ok(layout.includes('site.css?v=20270102-31') && sw.includes('site.css?v=20270102-31'), "Layout and Service Worker must use the same mobile header stylesheet version");
assert.ok(jobs.includes('id="resident-jobs-status"') && jobs.includes('aria-atomic="true"'), "Vacancy feed must expose a concise accessible status");
assert.ok(jobs.includes('id="resident-jobs-feed" aria-busy="true"') && !jobs.includes('id="resident-jobs-feed" aria-live="polite"'), "Vacancy cards must not be announced as one large live region");
assert.ok(jobs.includes('feed.replaceChildren(make("p", "empty", emptyText))') && jobs.includes('feed.setAttribute("aria-busy", "false")'), "Vacancy feed must clear loading state for empty results");
assert.ok(jobs.includes("Показано вакансий:"), "Vacancy search must announce the result count");
assert.ok(layout.includes('rel="apple-touch-icon"') && layout.includes('navigator.serviceWorker.register'), "PWA icon and Service Worker registration are required");
const telegramCallback = await read("functions/api/auth/telegram/callback.js");
assert.ok(telegramCallback.includes('host === "t.me" && picture.pathname.startsWith("/i/userpic/")'), "Telegram callback must accept the documented public profile photo route");
console.log("Portal dashboard, search, PWA, weather and account menu checks passed.");

assert.ok(layout.indexOf('id="weather-widget"') > layout.indexOf('<nav class="nav-tiles nav-primary"') && layout.indexOf('id="weather-widget"') < layout.indexOf("</nav>", layout.indexOf('<nav class="nav-tiles nav-primary"')) && layout.indexOf('id="header-account"') < layout.indexOf("</nav>", layout.indexOf('<nav class="nav-tiles nav-primary"')) && layout.includes('class="weather-brand-label">Лошница</span>') && !layout.includes('class="brand" href="/">Лошница'), "Weather and account controls must be siblings inside the single primary navigation grid");
assert.ok(!layout.includes('href="/news/" aria-label="Новости"') && layout.includes('<a href="/news/"><img src="/assets/icons/news.svg"'), "News must be moved from the primary row into More");
assert.ok(layout.includes('class="account-nav-login nav-tile"'), "Guest account entry must use the navigation tile style");
const accountMenu = await read("assets/account-menu.js");
const accountMenuCss = await read("assets/account-menu.css");
assert.ok(accountMenu.includes('fetch("/api/auth/me"') && accountMenu.includes('data.authenticated !== true'), "Header account must reflect the server-verified session state");
assert.ok(accountMenu.includes('"account-nav-trigger nav-tile"') && accountMenu.includes('"nav-tile-label", "Кабинет"') && accountMenu.includes('panel.setAttribute("popover", "manual")'), "Account must use the navigation tile style and a top-layer information panel");
assert.ok(accountMenu.includes('fetch("/api/auth/logout"') && accountMenu.includes('user.display_name'), "Signed-in account menu must show identity and provide real logout");
assert.ok(!accountMenu.includes('addLink(links, "/account/", "Мой профиль")'), "Account dropdown must not duplicate the profile link shown by the header identity");
assert.ok(accountMenu.includes('url.pathname.startsWith("/i/userpic/")'), "Account avatar must accept Telegram's public profile photo URL format");
assert.ok(accountMenuCss.includes(".account-nav-panel") && accountMenuCss.includes(".account-nav-trigger,.account-nav-login{display:flex") && accountMenuCss.includes("@media(max-width:760px)") && accountMenuCss.includes("@media(max-width:760px)"), "Account must be separated from five primary destinations with a responsive utility control");
assert.ok(accountMenuCss.includes('.account-nav-details[open]{position:relative;z-index:30}') && accountMenuCss.includes('.account-nav-panel{z-index:31}') && accountMenuCss.includes('.account-nav-details[open]>.account-nav-trigger{visibility:hidden}'), "Open account panel must stack above the More navigation tile and hide the account trigger");
assert.ok(accountMenu.includes('identity.href = "/account/"') && accountMenu.includes('"Личный кабинет"'), "Personal cabinet must be reachable from the user identity block");
assert.ok(accountMenu.includes('details.addEventListener("toggle"') && accountMenu.includes('panel.showPopover()') && accountMenu.includes('setTimeout(closePanel, 3000)') && accountMenuCss.includes('.header.account-panel-open .nav-more>.nav-more-trigger{visibility:hidden}'), "Account panel must use the top layer and close after three seconds idle");
const moreMenuStart = layout.indexOf('<div id="nav-more-menu"');
const moreMenuEnd = moreMenuStart >= 0 ? layout.indexOf("</div>", moreMenuStart) : -1;
const moreMenu = moreMenuStart >= 0 && moreMenuEnd >= 0 ? layout.slice(moreMenuStart, moreMenuEnd + 6) : "";
assert.ok(!moreMenu.includes('href="/account/"') && !moreMenu.includes("Личный кабинет"), "Personal cabinet must not be duplicated in the More menu");
assert.ok(layout.includes('<div class="nav-more">') && layout.includes('<button class="nav-tile nav-more-trigger"') && layout.includes('more.toggleAttribute("open",!isOpen)') && layout.includes('aria-expanded'), "More navigation must use an explicit accessible button toggle");
assert.ok(css.includes("body.homepage .header .head>nav.nav-primary>.nav-tile[aria-current=\"page\"]") && css.includes("background:#EFF6FF!important"), "Active Home tile must use the same fill as other active navigation tiles");
assert.ok(layout.includes('account-menu.css?v=20270102-10') && layout.includes('account-menu.js?v=20270102-10'), "Account menu assets must be versioned after the UX update");

assert.ok(!layout.slice(layout.indexOf('<div id="nav-more-menu"'), layout.indexOf("</div>", layout.indexOf('<div id="nav-more-menu"'))).includes('site-theme-select'), "Theme selector must not occupy the More menu");
assert.ok(layout.includes('class="theme-setting footer-theme-setting"') && layout.includes('Оформление сайта'), "Theme selector must be available in the site footer");
assert.ok(layout.includes('site.css?v=20270102-31') && sw.includes('site.css?v=20270102-31') && sw.includes('"v71"'), "Footer theme and page transition CSS must be cache-versioned");
assert.ok(css.includes('@view-transition{navigation:auto}') && css.includes('.header{view-transition-name:loshnica-site-header}') && css.includes('::view-transition-new(loshnica-site-header){animation:none}'), "Cross-document navigation must preserve the shared header without a flash");

assert.ok(css.includes('grid-template-areas:"nav"!important') && css.includes('grid-template-columns:minmax(0,1fr)!important') && css.includes('grid-template-rows:60px!important'), "Header must keep brand, five buttons and weather in one row on mobile");
assert.ok(css.includes('height:64px!important') && css.includes('height:60px!important'), "Header blocks must share fixed row heights on desktop and mobile");
assert.ok(accountMenu.includes('panel.setAttribute("popover", "manual")') && accountMenu.includes('panel.showPopover()') && accountMenu.includes('setTimeout(closePanel, 3000)'), "Account panel must open in the browser top layer and close after three seconds idle");
assert.ok(accountMenu.includes('"pointerdown", "keydown", "click", "focusin", "touchstart"'), "Account panel activity must reset the idle close timer");
assert.ok(accountMenuCss.includes("right:auto!important") && accountMenuCss.includes("bottom:auto!important") && !accountMenuCss.includes("inset:auto!important"), "Top-layer account popup must honor its calculated position beside the avatar");

assert.ok(css.includes('grid-template-columns:repeat(6,minmax(0,1fr))!important') && css.includes('.weather-brand-label') && css.includes('.weather-readout'), "Mobile masthead must reserve separate space for the Loshnitsa brand and weather");

assert.ok(css.includes('width:64px!important') && css.includes('width:60px!important') && css.includes('flex-direction:column!important'), 'Weather control must use the same compact square tile footprint as navigation on desktop and mobile');

assert.ok(css.includes('.weather-readout{\n  display:flex!important;') && css.includes('.weather-brand-label{') && css.includes('grid-template-columns:repeat(6,minmax(0,1fr))!important'), 'Weather control must be a compact horizontal tile with temperature before the icon');
assert.ok(css.includes('account-nav-avatar{') && css.includes('width:32px!important;height:32px!important;flex-basis:32px!important') && css.includes('width:22px!important;height:22px!important;flex-basis:22px!important'), 'Account avatar must match navigation icon sizing at standard and narrow mobile widths');

const masthead = css.slice(css.lastIndexOf("/* Unified six-tile masthead: the Loshnitsa identity and live weather share one control. */"));
assert.ok(masthead.includes("grid-template-columns:repeat(6,minmax(0,1fr))") && masthead.includes("height:60px!important") && masthead.includes(">nav.nav-tiles.nav-primary>#weather-widget") && masthead.includes(".account-nav .account-nav-login") && masthead.includes(".account-nav>.account-nav-details"), "All six masthead controls, including the signed-in account wrapper, must share one six-column grid and 60px height");
assert.ok(masthead.includes(":has(>#weather-widget[hidden])") && masthead.includes("grid-template-columns:repeat(5,minmax(0,1fr))") && masthead.includes(".weather-brand-label") && masthead.includes(".weather-readout"), "Navigation must collapse to five equal cells while weather is unavailable");
assert.ok(!css.includes("/* Compact weather control: keep it visibly shorter than the masthead row. */") && !css.includes("/* Header alignment fix: make the weather tile match the five navigation tiles. */"), "Conflicting weather-only height overrides must be removed");
assert.ok(accountMenuCss.includes('.account-nav-icon .account-nav-avatar img') && accountMenuCss.includes('max-height:32px!important'), "Cabinet avatar image must match the 32px navigation glyph size at every breakpoint");

assert.ok(masthead.includes("> #weather-widget") || masthead.includes(">nav.nav-tiles.nav-primary>#weather-widget"), "Weather control must use the shared navigation tile styles");
assert.ok(css.includes('background-color:#FFFFFF!important') && css.includes('.nav-tile-icon{') && css.includes('.account-nav-trigger'), "All masthead buttons and icon wells must use the same fill as the white header");
assert.ok(accountMenuCss.includes('background-color:#FFFFFF!important') && accountMenuCss.includes('.account-nav-login'), "Signed-in and guest account buttons must share the header fill");

assert.ok(css.includes("grid-template-columns:minmax(64px,1.25fr) repeat(5,minmax(0,1fr))!important") && css.includes("grid-template-columns:minmax(60px,1.25fr) repeat(5,minmax(0,1fr))!important"), "Mobile weather tile must receive extra width for the Loshnitsa label");
assert.ok(css.includes("font-size:clamp(.5rem,2.1vw,.58rem)!important") && css.includes("overflow:visible!important") && css.includes("white-space:nowrap!important"), "Loshnitsa label must remain readable and untruncated on narrow phones");
assert.ok(layout.includes("site.css?v=20270102-31") && sw.includes("site.css?v=20270102-31") && sw.includes('"v71"'), "Mobile weather tile update must refresh stylesheet and Service Worker caches");

assert.ok(css.includes("body:not(.homepage) main#main-content > .wrap.page") && css.includes("background:#EAF3FF") && css.includes("main#main-content > .wrap.article"), "All non-home content pages and articles must use the shared pale-blue outer content shell");

assert.ok(css.includes("body:not(.homepage) .header") && css.includes("background:#EAF1FA!important") && css.includes("border-bottom-color:transparent!important"), "Inner-page masthead must share the homepage pale-blue backdrop without a white strip");
