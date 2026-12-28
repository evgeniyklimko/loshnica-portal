-- Store the latest profile-photo URL returned by Telegram OIDC.
-- The value is refreshed on each successful login and is never user-editable.
ALTER TABLE users ADD COLUMN telegram_picture_url TEXT;
