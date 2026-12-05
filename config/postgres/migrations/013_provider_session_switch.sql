ALTER TABLE browser_sessions ADD COLUMN oidc_logout_hint text;
ALTER TABLE local_sign_in_continuations ADD COLUMN after_provider_logout boolean NOT NULL DEFAULT FALSE;
