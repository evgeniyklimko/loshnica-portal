const OWNER_PREVIEW_BRANCH = "feature/admin-vacancy-management";
const OWNER_PREVIEW_ORIGIN = "https://feature-admin-vacancy-manage.loshnica.pages.dev";

export function getPublicOrigin(request, env) {
  const requestOrigin = new URL(request.url).origin;
  const configuredOrigin = new URL(env.PUBLIC_ORIGIN).origin;

  // CF_PAGES_BRANCH is provided by Pages at runtime. Pin every deployment URL
  // from this branch to its stable alias without changing other Preview branches.
  if (
    env.CF_PAGES_BRANCH === OWNER_PREVIEW_BRANCH ||
    requestOrigin === OWNER_PREVIEW_ORIGIN
  ) {
    return OWNER_PREVIEW_ORIGIN;
  }
  return configuredOrigin;
}
