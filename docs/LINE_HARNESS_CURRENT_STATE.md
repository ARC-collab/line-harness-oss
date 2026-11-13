# LINE Harness 最新基準

確認日: 2026-11-13。ユーザー指定により、以下の作業フォルダを現在の開発基準とする。

- フォルダ: `C:/Users/minor/OneDrive/Documents/LINE Harnessタグを新規作成する機能`
- ブランチ: `codex/consultation-automation`
- origin: `https://github.com/ARC-collab/line-harness-oss.git`
- upstream: `https://github.com/Shudesu/line-harness-oss.git`
- `ChatGPT/LINE Harness構築` はLINE部署の作業場所。実装の基準を取り違えない。

## 本体全体の照合（2026-11-13）

確認時の作業版HEADは `2b3e8d820d1639722f76f030751c2543dfca1fe8`。origin/upstreamをfetchして比較した。

| 対象 | 確認値 | 意味 |
|---|---|---|
| 自社作業版 | `codex/consultation-automation`, package.json `0.17.0` | 個別相談等の独自拡張を含む開発基準 |
| 自社GitHub main | `e224f3a8a6955daffc98bbc2652290c83d5cc7f4` | 照合時、作業版が11コミット先行、main固有は0 |
| 公式公開リリース | `v0.26.1`, 2026-11-01公開 | GitHub Releases APIで確認 |
| 公式main | `1c9319a39d57a5ad361127f3a86d4e85adfab0a2`, 2026-11-04 | 作業版固有11、公式側固有171コミット。公開タグ以降の変更も含む |

比較件数は照合時点の値。資料更新コミットによって自社側の件数は増える。READMEのv0.14.1、package.jsonの0.17.0、稼働版の識別情報を混同しない。

公式の現名称はL Harness。互換性のためリポジトリ名などはLINE Harnessのまま維持されている。

### 本体の機能と参照先

以下はローカルの管理画面・ルート登録・サービス実装を確認した一覧。有効設定や外部サービスとの疎通を意味しない。

| 分野 | 現在の実装と主な参照先 |
|---|---|
| CRM | 友だち、タグ、個別チャット、未返信、重複検出。`routes/friends.ts`, `tags.ts`, `chats.ts`, `conversations.ts`, `duplicates.ts` |
| 配信 | シナリオ、一斉配信、テンプレート、リマインダー、友だち追加時設定。`apps/web/src/app/`, `services/immediate-first-step.ts` |
| 導線・分析 | リファラルリンク、クリック追跡、CV、スコアリング、アフィリエイト。`routes/tracked-links.ts`, `entry-routes.ts`, `conversions.ts`, `scoring.ts`, `affiliates.ts` |
| 自動化 | フォーム、自動返信、Webhook、IF-THEN。`routes/forms.ts`, `auto-replies.ts`, `webhooks.ts`, `automations.ts` |
| 予約 | 予約管理、メニュー、担当スタッフ、イベント、Calendar・Meet・Notion。下記個別相談表を参照 |
| 複数アカウント | LINEアカウント、プール、BAN検知、移行。`routes/line-accounts.ts`, `traffic-pools.ts`, `health.ts` |
| 管理・外部操作 | スタッフ・権限、更新、緊急操作、SDK、MCP。`apps/web/src/components/layout/sidebar.tsx`, `packages/sdk`, `packages/mcp-server` |
| 定期処理 | ステップ配信・予約配信・キュー・リマインド・インサイト・期限切れ処理。`apps/worker/src/index.ts` のscheduled |

構成はNext.js管理画面、Hono/Cloudflare Worker、D1、R2、LIFF。管理画面は43個のpage.tsxを確認。Workerルートの登録根拠は `apps/worker/src/index.ts`。

### 稼働環境での読み取り確認

公開URL `https://line-harness.arc-line-harness.workers.dev` に対して次のみ実施した。

- `/api/health`: HTTP 200、`status: ok`。Workerの起動とルーティングの確認であり、DBやLINE送信の正常性を保証しない。
- `/admin/version`: HTTP 200。ただし `0.0.0-dev`、各hashはゼロ、released_atは1970年の開発用初期値。稼働コミットとローカルHEADの一致は判定できない。
- ローカル `_version.ts` も開発用stub。稼働識別を改善する際は既存の `apps/worker/scripts/inject-version.ts` 等を確認する。
- 認証付き管理API、顧客データ、本番DB、実配信は今回の検証対象に含めていない。

### 公式版を取り込む際の具体的な差分

公式mainとの差分は695ファイル（比較時点）。今回の作業は現状の照合・記録であり、公式コードのマージや本番更新は実施していない。

- 最新公開版はLIFF SDK 2.31.2等へ更新済み。公式mainはタグ以降の認証強化・IG署名リンク・コスト検証等も含む。公開タグと開発先端を区別する。
- 自社の050は相談自動化、051はNotion同期。一方公式は050がtracked linksの重複制御、051がCalendar予約やwebinarで、番号が重なる。DB変更はファイル名・内容・適用履歴を照合して統合する必要がある。
- 公式mainは074（認証強化）、075（IG署名リンク）まで進んでいる。個別相談拡張を残し、データ移行と認証移行を検証することが次の更新計画の前提。

出典: [公式リポジトリ](https://github.com/Shudesu/line-harness-oss)、[v0.26.1](https://github.com/Shudesu/line-harness-oss/releases/tag/v0.26.1)、上記SHAに固定したGitオブジェクト。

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
- `2b3e8d8`: 通知文編集、フォーム編集、画像拡大、スキル3件と基準資料の保存。

## 確認範囲

2026-11-13の再確認でWorkerの型チェックと関連テスト28件が成功。スキルの標準検証はPythonのPyYAML不足で起動できなかったため、フロントマター・未完了プレースホルダー・配置済みスキルとリポジトリ控えの一致を代替チェックした。

本体全体の追加確認でWorkerの全テスト65ファイル・697件が成功。直前の同一アプリコードに対する管理画面ビルドも公開API URLを指定して成功している（ビルド環境変数未指定では失敗する）。テストはローカル検証であり、本番エンドツーエンド動作の証明ではない。

この記録はローカルコードの基準であり、本番の設定値・DB移行適用・デプロイ状態は別途照合する。NOTION_API_TOKEN、NOTION_DATA_SOURCE_ID、Google Calendar認証、メニュー設定によって連携可否が変わる。秘密値と顧客データは記録しない。

管理画面の操作や本番更新を伴わない検証例:

```powershell
pnpm --filter worker typecheck
pnpm --filter worker exec vitest run src/services/google-calendar.test.ts src/services/notion.test.ts src/services/booking-notifier.test.ts src/services/booking-confirm.test.ts src/routes/booking-admin.test.ts
pnpm --filter web build
```

`.codex-wrangler-diagnose.toml` は接続診断用のローカル設定として、この基準コミットから除外している。
