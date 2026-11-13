-- メニューごとの予約通知テンプレート。
-- NULL の場合は Worker 側の既定文面を使用する。
ALTER TABLE menus ADD COLUMN requested_notification_message TEXT;
ALTER TABLE menus ADD COLUMN confirmed_notification_message TEXT;
ALTER TABLE menus ADD COLUMN confirmed_with_meet_notification_message TEXT;
