import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [page, publicApi, adminQueue, adminAction, migration, moderation, layout, originHelper, authStart, authCallback, directoryPage, hospitalDirectoryEntry, committeeDirectoryEntry, kindergartenDirectoryEntry, triTsenyDirectoryEntry, feedMillDirectoryEntry] = await Promise.all([
  read("../src/services.njk"),
  read("../functions/api/services.js"),
  read("../functions/api/admin/services.js"),
  read("../functions/api/admin/services/[id].js"),
  read("../migrations/0017_services_directory.sql"),
  read("../src/moderation.njk"),
  read("../src/_includes/layout.njk"),
  read("../functions/_lib/public-origin.js"),
  read("../functions/api/auth/telegram/start.js"),
  read("../functions/api/auth/telegram/callback.js"),
  read("../src/directory.njk"),
  read("../src/directory/loshnitsa-hospital.md"),
  read("../src/directory/loshnitsa-rural-executive-committee.md"),
  read("../src/directory/loshnitsa-kindergarten.md"),
  read("../src/directory/loshnitsa-tri-tseny.md"),
  read("../src/directory/loshnitsa-feed-mill.md")
]);

const categories = [
  "Дом и бытовой ремонт",
  "Электрика и сантехника",
  "Строительство и участок",
  "Автомобили и техника",
  "Уборка и помощь по дому",
  "Красота и уход",
  "Обучение и занятия",
  "Дети, пожилые люди и питомцы",
  "Фото, видео и мероприятия",
  "Компьютеры и онлайн-помощь",
  "Документы и профессиональная помощь",
  "Перевозка и доставка",
  "Другое"
];

assert.match(page, /permalink: \/services\/index\.html/);
assert.match(page, /13 направлений/);
assert.match(page, /data-service-mode="seeker"/);
assert.match(page, /data-service-mode="provider"/);
assert.match(page, /id="services-form"/);
assert.match(page, /id="services-account-state"/);
assert.ok(page.includes('href="/account/">войдите через Telegram в личном кабинете'), "Unauthenticated visitors must have a direct Telegram sign-in path.");
assert.match(page, /rate_limit:"Вы уже отправили три записи за последний час/);
assert.match(page, /challenge_required:"Не пройдена проверка безопасности/);
for (const category of categories) {
  assert.ok(page.includes(category), `Services form/page is missing category: ${category}`);
}
assert.match(layout, /href="\/services\/">Услуги мастеров/);

assert.ok(page.includes('categoryCount.textContent=cards.length+" направлений"'), "The service category count must stay in sync with the available categories.");
assert.ok(directoryPage.includes("item.data.phone or item.data.phones"), "The directory must render both single and multiple phone contacts.");
assert.ok(directoryPage.includes("item.data.address or item.data.phone or item.data.phones or item.data.website"), "The directory details wrapper must render entries that only have a phone array.");
assert.ok(directoryPage.includes('role="group" aria-label="Телефоны"'), "Multiple phone numbers must be grouped accessibly.");
assert.ok(directoryPage.includes('query.replace(/\\D/g, "")') && directoryPage.includes('cardDigits.includes(queryDigits)'), "The directory search must find phone numbers regardless of spaces and punctuation.");
for (const phone of ["+375 17 772-53-13", "+375 17 772-57-39", "+375 17 772-52-16", "+375 17 772-52-35"]) {
  assert.ok(hospitalDirectoryEntry.includes(phone), "The hospital directory entry is missing a phone number: " + phone);
}

for (const phone of ["+375 17 772-52-17", "+375 17 772-53-17", "+375 17 772-56-16", "+375 17 772-58-34"]) {
  assert.ok(committeeDirectoryEntry.includes(phone), "The rural executive committee entry is missing a contact: " + phone);
}
assert.ok(kindergartenDirectoryEntry.includes("+375 17 772-56-54"), "The kindergarten directory entry must include its published contact.");
assert.ok(triTsenyDirectoryEntry.includes("+375 29 340-14-48"), "The Tri Tseny directory entry must include the number from the official chain listing.");
for (const phone of ["+375 17 772-52-83", "+375 17 772-56-66", "+375 17 772-69-90"]) {
  assert.ok(feedMillDirectoryEntry.includes(phone), "The feed mill directory entry is missing a published contact: " + phone);
}
assert.match(moderation, /Услуги мастеров: очередь модерации/);
assert.match(moderation, /fetch\('\/api\/admin\/services'/);
assert.match(moderation, /fetch\('\/api\/admin\/services\//);

assert.match(migration, /CREATE TABLE IF NOT EXISTS services/);
assert.match(migration, /CREATE TABLE IF NOT EXISTS service_rate_limits/);
assert.match(migration, /CREATE TABLE IF NOT EXISTS service_moderation_events/);
assert.match(migration, /CHECK \(mode IN \('provider', 'seeker'\)\)/);
assert.match(migration, /CHECK \(contact_public IN \(0, 1\)\)/);
assert.match(migration, /CHECK \(status IN \('pending', 'published', 'rejected', 'archived'\)\)/);

assert.match(publicApi, /WHERE s\.status = 'published' AND u\.status = 'active'/);
assert.match(publicApi, /CASE WHEN s\.contact_public = 1 THEN s\.contact ELSE NULL END AS public_contact/);
assert.match(publicApi, /if \(!isSameOrigin\(request\)\)/);
assert.match(publicApi, /const user = await getSessionUser\(request, env\)/);
assert.match(publicApi, /body\.consent !== true/);
assert.match(publicApi, /< 3/);
assert.match(publicApi, /'pending'\)/);
assert.match(page, /item\.public_contact/);
assert.doesNotMatch(page, /item\.contact\b/);

assert.ok(page.includes('name="service_area"'), "The form must expose the service-area field.");
assert.ok(page.includes("payload.turnstile_token="), "The form must send the Turnstile response.");
assert.ok(page.includes("item.service_area"), "Published cards must show the service area.");
assert.ok(publicApi.includes("const area = clean(body.service_area, 200)"), "The API must accept the service-area field.");
assert.ok(publicApi.includes("service_area, service_format"), "The database insert must persist the service area.");
assert.ok(publicApi.includes("clean(body.turnstile_token, 4096)"), "The API must read the challenge token.");
assert.ok(publicApi.includes("verifyTurnstile("), "The API must validate Turnstile outside preview test mode.");
assert.ok(publicApi.includes('env.ALLOW_PREVIEW_TEST_SUBMISSIONS === "true"'), "Preview bypass must require an explicit flag.");
assert.ok(publicApi.includes('hostname === "sandbox-integration.loshnica.pages.dev"'), "Preview bypass must be restricted to the permanent Sandbox hostname.");
assert.ok(!publicApi.includes('hostname.endsWith(".loshnica.pages.dev")'), "Temporary branch previews must not bypass Turnstile.");
assert.ok(publicApi.includes("DELETE FROM service_rate_limits WHERE created_at < datetime('now', '-24 hours')"), "The rate-limit ledger must be cleaned up.");
assert.ok(page.includes("form.reset();form.elements.mode.value=mode;category.value=selectedCategory;"), "A successful submission must preserve the selected mode and category for the next entry.");
assert.ok(page.includes("window.turnstile.reset()"), "The Turnstile challenge must reset after every submission attempt so its one-time token is not reused.");

assert.match(originHelper, /CF_PAGES_BRANCH && env\.CF_PAGES_BRANCH !== "main"/);
assert.match(originHelper, /return requestUrl\.origin/);
assert.match(originHelper, /requestUrl\.protocol !== "https:"/);
assert.match(originHelper, /requestUrl\.hostname\.endsWith\("\.loshnica\.pages\.dev"\)/);
assert.match(originHelper, /configuredOrigin\.protocol !== "https:"/);

assert.match(originHelper, /new URL\(env\.PUBLIC_ORIGIN\)/);
assert.match(originHelper, /return configuredOrigin\.origin/);
assert.match(authStart, /getPublicOrigin\(request, env\)/);
assert.match(authCallback, /getPublicOrigin\(request, env\)/);
assert.match(authCallback, /url\.origin !== publicOrigin/);
assert.match(authCallback, /"location": publicOrigin \+ "\/submit\/\?login=ok"/);

assert.match(adminQueue, /admin\.telegram_sub !== env\.ADMIN_TELEGRAM_SUBJECT/);
assert.match(adminAction, /admin\.telegram_sub !== env\.ADMIN_TELEGRAM_SUBJECT/);
assert.match(adminAction, /if \(!isSameOrigin\(request\)\)/);
assert.match(adminAction, /const ALLOWED = new Set\(\["published", "rejected", "archived"\]\)/);
assert.match(adminAction, /invalid_status_transition/);
assert.match(adminAction, /INSERT INTO service_moderation_events/);

console.log("Services directory static wiring checks passed: UI fields, service-area flow, Turnstile wiring, preview-only bypass, rate-limit cleanup, public contact privacy, owner-only moderation and migration.");
