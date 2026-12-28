const isProduction = process.env.CF_PAGES_BRANCH === "main";

module.exports = {
  turnstileEnabled: isProduction,
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || (
    isProduction
      ? "0x4AAAAAAHEfNnoga1kZlh9k"
      : "0x4AAAAAAHEfNnoga1k"
  )
};
