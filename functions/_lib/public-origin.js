const OWNER_PREVIEW_ORIGIN = "https://feature-admin-vacancy-manage.loshnica.pages.dev";

export function getPublicOrigin(request, env) {
  const requestOrigin = new URL(request.url).origin;
  const configuredOrigin = new URL(env.PUBLIC_ORIGIN).origin;

  // Keep the owner-panel preview isolated from the shared Preview origin used by other branches.
  if (requestOrigin === OWNER_PREVIEW_ORIGIN) return OWNER_PREVIEW_ORIGIN;
  return configuredOrigin;
}
