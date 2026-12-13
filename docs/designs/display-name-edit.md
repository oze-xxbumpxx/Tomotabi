# 設計書: display-name-edit

- ステータス: confirmed
- レベル: L3
- 関連: docs/requirements/display-name-edit.md / 論点の記録 docs/discussions/display-name-edit.md / docs/designs/m1-auth-onboarding.md

## この設計を一言で

`PATCH /api/me`を足し、旅行のメニューの「名前を変更」から開くシートで自分の名前を直せるようにする。名前は`identity.users.name`の1か所にあるので、ここを書き換えるだけで全部の画面が新しい名前になる。

## 背景

名前は初期登録のときにGoogleの名前が入り、変える方法が無い（要件定義「背景」）。

## 目的

ログインしている人が、自分の名前を1〜20文字で、相手と違う名前に変えられる。

## 要件

docs/requirements/display-name-edit.md

## 対象範囲

- `packages/contracts`: `MeUpdate`の型、`auth.json`の`PATCH /api/me`
- `apps/api`: identityモジュールのユースケース・入出力のポート・PostgreSQLの実装・コントローラー、DBの権限のmigration
- `apps/web`: 名前の変更のAPIの入口、旅行のメニューの項目、名前を直すシート
- 生成物（`apps/*/src/**/generated/`）の再生成

## 対象外

要件定義「対象外」のとおり。

## 現状構成

```mermaid
flowchart LR
  menu["旅行のメニュー<br/>{名前} としてログイン中"] -->|GET /api/me| me["MeController"]
  me --> getMe["GetMeUseCase"] --> reader["PgIdentityReader"] --> users[("identity.users.name")]
  home["ホーム・精算・通知の読み取り"] -->|JOIN| users
  bauth["Better Auth /update-user"] -.止めてある.-> users
```

## 変更後構成

```mermaid
flowchart LR
  sheet["名前を直すシート"] -->|PATCH /api/me| me["MeController"]
  me --> rename["RenameMeUseCase"]
  rename --> writer["PgIdentityWriter"]
  writer --> users[("identity.users.name")]
  writer -->|相手の名前を読む| allow[("identity.allowed_google_accounts")]
  home["ホーム・精算・通知の読み取り"] -->|JOIN（変更なし）| users
```

## データフロー

```mermaid
sequenceDiagram
  participant W as シート
  participant A as API
  participant D as DB
  W->>A: PATCH /api/me {displayName}
  A->>A: 前後の空白を除き、1〜20文字か確かめる
  A->>D: BEGIN、相手の名前を読む
  alt 相手と同じ
    A-->>W: 422 DISPLAY_NAME_SAME_AS_PARTNER
  else 違う
    A->>D: UPDATE users SET name, updated_at
    A->>D: COMMIT
    A-->>W: 200 Me
    W->>W: meのキャッシュを置き換え、ほかの取得を取り直す
  end
```

## API 設計

`PATCH /api/me`

- 認証: セッションのCookie（`GET /api/me`と同じ）。書き込みなのでOriginを確かめる（既存の`OriginGuard`）。
- 本文: `{ "displayName": string }`（必須。`additionalProperties: false`。契約の`maxLength`は検証の目安として20を書き、APIはコードポイントで数え直す）。
- 成功: 200で`Me`（`GET /api/me`と同じ形）。`Cache-Control: private, no-store`。
- 失敗:
  - 422 `VALIDATION_FAILED`: 空白だけ・20文字超（旅行名と同じ`BoundedText`の規則）。空の文字列は契約の`minLength`で400になる（旅行名と同じ）。
  - 422 `DISPLAY_NAME_SAME_AS_PARTNER`: 前後の空白を除いて相手の名前と同じ。
  - 400 `INVALID_REQUEST`: 本文の形が違う。401 / 403 / 503は`GET /api/me`と同じ。
- `Idempotency-Key`と`X-Expected-Version`は求めない。名前を同じ値に設定し直しても結果は変わらないので、再送で二重に何かが作られることがない。webも`Idempotency-Key`を付けずに送る。版の確認は論点の記録で決定（付けない）。

## DB 設計

- 列・表は変えない。
- migrationを1つ足す: `GRANT UPDATE ("name") ON "identity"."users" TO app_runtime;`（今は`email_verified`と`updated_at`だけ）。
- 長さの上限はDBの制約にしない。20文字を超える今の名前（Googleの名前）があっても、migrationが失敗しないようにするため。

## フロントエンド設計

- `features/auth/api/me-api.ts`に`renameMe`を足す。同じ名前の再送は結果が変わらないので、端末に送信中の要求を残す共通の送信（`createMutationRequest`）は使わず、`callApi`で送る。結果がわからないときは、そのままもう一度保存してもらう。
- `features/auth/ui/display-name-sheet.tsx`を新しく作る。既存の`Sheet`の部品を使い、見出しは「名前を変更」、入力欄の見出しは「名前」、ボタンは「保存する」（ToDoのカテゴリ名のシートと同じ）。入力欄には今の名前を入れ、空や20文字超のときは保存のボタンを押せなくし、理由を入力欄の下に出す。
- 旅行のメニューの「旅行を切り替え」の下に「名前を変更」（鉛筆ではなく人の印）を足す。ログアウトの項目とは区切り線で離れたまま。
- 保存に成功したら、返ってきた`Me`で`ME_QUERY_KEY`のキャッシュを置き換え、ほかの取得（ホーム・精算・記録）を`invalidateQueries`で取り直す。名前は取得のたびにDBから読むので、取り直せば新しい名前になる。
- 422 `DISPLAY_NAME_SAME_AS_PARTNER`は「相手と同じ名前にはできません」、通信の失敗は既存の保存の失敗の表示を使い、入力は残す。

## バックエンド設計

- `adapter/inbound/rename-me.input-port.ts`: `execute(userId, displayName, sessionExpiresAt): Promise<Me | null>`（本人が見つからないときはnullで、コントローラーが401にする）。
- `usecase/rename-me.usecase.ts`: `BoundedText.parse(value, 20)`で検証し、失敗は422 `VALIDATION_FAILED`。書き込みのポートを呼ぶ。
- `adapter/outbound/identity-writer.ts`: `rename(userId, name): Promise<"renamed" | "same-as-partner" | "not-found">`。
- `infrastructure/pg-identity-writer.ts`: 1つのトランザクションで、許可リストの有効な相手の`users.name`を読み、同じなら止める。違えば`UPDATE identity.users SET name, updated_at WHERE id`。
- 二人が同時に相手と同じ名前に変える場合は、相手の行を読んだ後の書き込みが互いに見えず、両方が通りうる。二人が同じ瞬間に互いの名前に変えることは使い方として起きないので、行のロックは取らない。
- `MeController`に`@Patch()`を足し、本文は生成した`RenameMeBody`（zod）で検証する。

## エラー処理

外部APIへの入出力は無い。DBのエラーは既存の書き込みと同じく例外のまま返し、共通のフィルターが503 / 500にする。

## ログと監視

既存の要求ログ（code・状態）に乗る。名前そのものはログに出さない。

## セキュリティ

- 変えられるのはセッションの本人の行だけ（`WHERE id = <セッションのuserId>`）。本文に利用者のIDを取らない。
- Better Authの`/update-user`は止めたまま（`better-auth.ts`の`DISABLED_PATHS`）。名前以外の列（email・image）は変えられない。
- 名前はReactの文字として出すので、HTMLとして解釈されない。通知の文面では既存どおり20文字に切る。
- DBの権限は`name`の列だけ足す。

## 性能

1行の読み取り1回と更新1回。特に対策はしない。

## テスト方針

- api単体: ユースケースの検証（空・空白・20文字・21文字・絵文字）と、相手と同じときの422。
- api結合（DBあり）: 名前が変わる、相手と同じなら変わらない、`app_runtime`の権限で更新できる、Originが無いと403。
- web: シートの入力・押せない条件・成功でメニューの名前が変わる・422の表示・失敗で入力が残る。

## 移行とリリース

- migrationは権限の追加だけ。結合検証環境で`GRANT`を当ててから、API・webを出す（既存のmigrationの手順）。
- 戻すときは機能のコードを戻せばよく、権限は残っても害が無い。

## リスク

- 20文字を超える今の名前の人は、名前を直さない限り保存できない（要件定義B-03で想定どおり）。
- 名前が変わっても、送信済みの通知は古い名前のまま（要件定義「前提」）。

## 決めたこと（問いと答え）

[docs/discussions/display-name-edit.md](../discussions/display-name-edit.md)

## 未決事項

なし。問いはすべて論点の記録で決定になった。
