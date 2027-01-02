export function getPublicOrigin(request, env) {
  const requestUrl = new URL(request.url);

  // The permanent Sandbox alias is registered with Telegram. Temporary
  // deployment URLs must redirect there before an OAuth state cookie is set.
  if (env.CF_PAGES_BRANCH === "sandbox/integration") {
    const configuredOrigin = new URL(env.PUBLIC_ORIGIN);
    if (
      configuredOrigin.protocol !== "https:" ||
      configuredOrigin.origin !== "https://sandbox-integration.loshnica.pages.dev"
    ) {
      throw new Error("Sandbox public origin is not the registered alias");
    }
    return configuredOrigin.origin;
  }

  // Other branch previews may use their own HTTPS Pages alias.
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
