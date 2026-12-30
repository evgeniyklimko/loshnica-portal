export function getPublicOrigin(request, env) {
  const requestUrl = new URL(request.url);

  // Branch previews use their own HTTPS Pages alias so Telegram's OAuth
  // state cookie and callback stay on the same deployment origin.
  if (env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main") {
    if (requestUrl.protocol !== "https:" || !requestUrl.hostname.endsWith(".loshnica.pages.dev")) {
      throw new Error("Untrusted Pages preview origin");
    }
    return requestUrl.origin;
  }

  const configuredOrigin = new URL(env.PUBLIC_ORIGIN);
  if (configuredOrigin.protocol !== "https:") {
    throw new Error("Production origin must use HTTPS");
  }
  return configuredOrigin.origin;
}
