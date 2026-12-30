export function getPublicOrigin(request, env) {
  const requestOrigin = new URL(request.url).origin;

  // Preview deployments use the origin the visitor actually opened. This keeps
  // Telegram's redirect URI and the state cookie on the same branch alias.
  // Production remains pinned to the configured canonical origin.
  if (env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main") {
    return requestOrigin;
  }

  return new URL(env.PUBLIC_ORIGIN).origin;
}
