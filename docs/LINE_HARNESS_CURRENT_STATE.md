# LINE Harness 最新基準

確認日: 2026-11-13。ユーザー指定により、以下の作業フォルダを現在の開発基準とする。

- フォルダ: `C:/Users/minor/OneDrive/Documents/LINE Harnessタグを新規作成する機能`
- ブランチ: `codex/consultation-automation`
- origin: `https://github.com/ARC-collab/line-harness-oss.git`
- upstream: `https://github.com/Shudesu/line-harness-oss.git`
- `ChatGPT/LINE Harness構築` はLINE部署の作業場所。実装の基準を取り違えない。

## 個別相談の実装

既存のフォーム・予約機能を拡張している。新規に同じ機能を作り直す前に次を確認する。

| 機能 | 主な実装 |
|---|---|
| 相談フォーム作成・編集、質問、送信後メッセージ、タグ | `apps/web/src/app/forms/page.tsx` |
| LINE内フォーム、送信後の日程選択案内 | `apps/worker/src/client/form.ts` |
| フォーム回答のNotion保存 | `apps/worker/src/routes/forms.ts`, `services/notion.ts` |
| 予約、受付・承認、確定時の連携 | `apps/worker/src/routes/booking.ts` |
| 予約メニューのNotion・Meet設定、通知文編集 | `apps/web/src/app/booking/menus/page.tsx` |
| Google Calendar認証・再認証 | `apps/worker/src/routes/calendar.ts` |
| 確定時のMeet発行、Notion回答行への予約追記 | `apps/worker/src/services/booking-integrations.ts` |
| LINE通知の変数置換、Meet有無別の文面 | `apps/worker/src/services/booking-notifier.ts` |
| 個別チャット画像の拡大と閉じる操作 | `apps/web/src/components/chats/chat-image.tsx` |

フォームから日程選択への案内は存在するが、実際の予約URLはフォームの送信後メッセージ等の設定を照合する。文面の存在だけで自動発行を断定しない。

## データベース変更

- `050_consultation_automation.sql`: Calendar接続、Notion/Meet有効化、予約のMeet URL・NotionページID。
- `051_forms_notion_sync.sql`: フォームのNotion同期。
- `052_form_submission_notion_page.sql`: フォーム回答とNotionページの紐付け。
- `053_booking_notification_templates.sql`: メニュー別の受付・確定・Meet付き確定通知文。

通知テンプレートはNULLなら既定文を使用し、旧クライアントでフィールドが省略された更新では既存文面を保持する。

## 変更履歴の起点

- `3ff56e2`: 個別相談のNotion・Google Meet連携。
- `e37e6f7`: LINEフォーム管理とNotion同期。
- `1f3008b`: フォーム送信後の日程選択案内。
- `26c64ff`: 確定予約を既存Notion回答行へ追記。
- `a89dbad`: Google Calendar再認証。
- 本文書と同じコミット: 通知文編集、フォーム編集、個別チャット画像拡大、予約認証の診断ログを記録。

## 確認範囲

2026-11-13の再確認でWorkerの型チェックと関連テスト28件が成功。スキルの標準検証はPythonのPyYAML不足で起動できなかったため、フロントマター・未完了プレースホルダー・配置済みスキルとリポジトリ控えの一致を代替チェックした。

この記録はローカルコードの基準であり、本番の設定値・DB移行適用・デプロイ状態は別途照合する。NOTION_API_TOKEN、NOTION_DATA_SOURCE_ID、Google Calendar認証、メニュー設定によって連携可否が変わる。秘密値と顧客データは記録しない。

管理画面の操作や本番更新を伴わない検証例:

```powershell
pnpm --filter worker typecheck
pnpm --filter worker exec vitest run src/services/google-calendar.test.ts src/services/notion.test.ts src/services/booking-notifier.test.ts src/services/booking-confirm.test.ts src/routes/booking-admin.test.ts
pnpm --filter web build
```

`.codex-wrangler-diagnose.toml` は接続診断用のローカル設定として、この基準コミットから除外している。
