-- 050_consultation_automation.sql
-- 個別相談メニューのNotion同期とGoogle Meet自動発行設定。

ALTER TABLE menus ADD COLUMN calendar_connection_id TEXT REFERENCES google_calendar_connections(id) ON DELETE SET NULL;
ALTER TABLE menus ADD COLUMN notion_sync_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE menus ADD COLUMN google_meet_enabled INTEGER NOT NULL DEFAULT 0;

ALTER TABLE bookings ADD COLUMN google_meet_url TEXT;
ALTER TABLE bookings ADD COLUMN notion_page_id TEXT;

CREATE TABLE IF NOT EXISTS google_calendar_oauth_states (
  state      TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);
