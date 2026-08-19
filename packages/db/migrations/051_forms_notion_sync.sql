-- フォーム回答を既存の Notion データソースへ保存する設定。
ALTER TABLE forms ADD COLUMN notion_sync_enabled INTEGER NOT NULL DEFAULT 0;
