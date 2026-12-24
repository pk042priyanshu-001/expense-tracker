-- Each user's look: light / dark / follow the device, an accent colour, and
-- whether festive decorations show around Diwali, Holi, Christmas and so on.
-- Safe to run more than once; existing users get the defaults.

ALTER TABLE users ADD COLUMN IF NOT EXISTS theme VARCHAR(10) NOT NULL DEFAULT 'system';
ALTER TABLE users ADD COLUMN IF NOT EXISTS accent VARCHAR(10) NOT NULL DEFAULT 'purple';
ALTER TABLE users ADD COLUMN IF NOT EXISTS festive BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_theme_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_theme_check CHECK (theme IN ('system', 'light', 'dark'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_accent_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_accent_check CHECK (accent IN ('purple', 'blue', 'teal', 'pink', 'orange'));
    END IF;
END $$;
