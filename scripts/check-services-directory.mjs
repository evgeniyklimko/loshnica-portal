import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [page, publicApi, adminQueue, adminAction, migration, moderation, layout] = await Promise.all([
  read("../src/services.njk"),
  read("../functions/api/services.js"),
  read("../functions/api/admin/services.js"),
  read("../functions/api/admin/services/[id].js"),
  read("../migrations/0017_services_directory.sql"),
  read("../src/moderation.njk"),
  read("../src/_includes/layout.njk")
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
assert.match(page, /12 направлений/);
assert.match(page, /data-service-mode="seeker"/);
assert.match(page, /data-service-mode="provider"/);
assert.match(page, /id="services-form"/);
assert.match(page, /id="services-account-state"/);
for (const category of categories) {
  assert.ok(page.includes(category), `Services form/page is missing category: ${category}`);
}
assert.match(layout, /href="\/services\/">Услуги мастеров/);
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

assert.match(adminQueue, /admin\.telegram_sub !== env\.ADMIN_TELEGRAM_SUBJECT/);
assert.match(adminAction, /admin\.telegram_sub !== env\.ADMIN_TELEGRAM_SUBJECT/);
assert.match(adminAction, /if \(!isSameOrigin\(request\)\)/);
assert.match(adminAction, /const ALLOWED = new Set\(\["published", "rejected", "archived"\]\)/);
assert.match(adminAction, /invalid_status_transition/);
assert.match(adminAction, /INSERT INTO service_moderation_events/);

console.log("Services directory checks passed: UI, navigation, categories, public contact privacy, submission guards, owner-only moderation and migration.");
