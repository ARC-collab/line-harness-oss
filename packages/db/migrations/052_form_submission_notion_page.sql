-- フォーム回答と予約確定を同じ Notion 行にまとめるため、作成済みページ ID を保持する。
ALTER TABLE form_submissions ADD COLUMN notion_page_id TEXT;

CREATE INDEX IF NOT EXISTS idx_form_submissions_friend_notion
  ON form_submissions (friend_id, notion_page_id, created_at DESC);
