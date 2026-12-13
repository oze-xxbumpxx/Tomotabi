# 実装計画: display-name-edit

- 前提となる設計書: docs/designs/display-name-edit.md
- レベル: L3
- 実装ルート: メインのセッション
- 判断理由: 既定

## 変更対象ファイル

- `packages/contracts/openapi/auth.json`: `PATCH /api/me`と`MeUpdate`を足す
- `packages/contracts/src/me.ts`、`packages/contracts/src/index.ts`: `MeUpdate`の型と、名前の上限の定数
- `orval.config.ts`: auth契約からAPI用のzodを生成し、入力の文字数の上限を外す（他の契約と同じ）
- `apps/api/src/modules/identity/controller/me.controller.ts`: `@Patch()`を足す
- `apps/api/src/modules/identity/identity.module.ts`: 新しいポートとユースケースをつなぐ
- `apps/web/src/features/auth/api/me-api.ts`、`apps/web/src/features/auth/index.ts`: 名前の変更の送信
- `apps/web/src/features/trips/ui/trip-menu.tsx`: 「名前を変更」の項目
- `apps/web/src/screens/home/home-screen.tsx`、`apps/web/src/screens/itinerary/itinerary-screen.tsx`: メニューからシートを開く
- 生成物: `apps/web/src/shared/api/generated/auth.ts`・`auth.zod.ts`

## 新規作成ファイル

- `apps/api/src/modules/identity/adapter/inbound/rename-me.input-port.ts`: 入口のポート
- `apps/api/src/modules/identity/adapter/outbound/identity-writer.ts`: 書き込みのポート
- `apps/api/src/modules/identity/usecase/rename-me.usecase.ts`: 検証と結果の振り分け
- `apps/api/src/modules/identity/infrastructure/pg-identity-writer.ts`: PostgreSQLの実装
- `apps/api/src/generated/auth.zod.ts`: 生成物
- `apps/api/drizzle/0016_identity_users_name_grant.sql`と`meta/_journal.json`の行: 権限
- `apps/web/src/features/auth/ui/display-name-sheet.tsx`: 名前を直すシート
- 試験: `apps/api/tests/identity/rename-me.usecase.test.ts`、`apps/api/tests/db/me-rename-http.db.test.ts`、`apps/web/tests/display-name-sheet.test.tsx`

## ファイルごとの変更内容

### 契約と生成

- 変更内容: `PATCH /api/me`（Origin必須、本文`MeUpdate { displayName: string(1..20) }`、200 `Me`、400 / 401 / 403 / 422 / 503）。
- 完了条件: `npm run api:check`が差分なしで通る。

### API

- 変更内容: 設計「バックエンド設計」のとおり。
- 完了条件: 単体の試験が通り、`npm run type-check`が通る。

### DB

- 変更内容: `GRANT UPDATE ("name") ON "identity"."users" TO app_runtime;`
- 完了条件: `npm run db:check`が通る。

### web

- 変更内容: 設計「フロントエンド設計」のとおり。
- 完了条件: 画面の試験が通る。

## 実装手順

1. 契約と生成 … `auth.json`・`me.ts`・`orval.config.ts` / `npm run api:generate` / `api:check`が通る
2. DBの権限 … migrationと`_journal.json` / `db:check`が通る
3. API … ポート・ユースケース・PostgreSQLの実装・コントローラー・モジュール / 単体の試験
4. web … 送信・シート・メニュー・2つの画面 / 画面の試験
5. 品質確認 … lint・type-check・test・build

## 依存関係

手順1の生成物を手順3と4が使う。手順2は手順3のDBの試験の前に要る。

## テスト計画

docs/tests/display-name-edit.md

## リスク

DBの試験はDockerが要る。手元に無いときはCIの`test:db`で確かめる。

## ロールバック

コードを戻す。権限は残っても害が無い。

## ドキュメント更新対象

- `docs/glossary.md`は変えない（新しい言葉は無い）。
