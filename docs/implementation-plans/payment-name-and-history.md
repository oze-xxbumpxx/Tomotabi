# 実装計画: payment-name-and-history（支払いの内容を必須にして、精算の履歴を見やすくする）

- 設計書: `docs/designs/payment-name-and-history.md`
- 論点の記録: `docs/discussions/payment-name-and-history.md`
- 試験計画: `docs/tests/payment-name-and-history.md`
- レベル: L2

## 実装の進め方

このセッションで1つのPRにまとめて実装する。直しは支払いを記録する画面と精算の履歴の2か所で、どちらも小さい。触るファイルが重ならないので、順に進める。

## タスク

| タスク           | 何を直すか                                                     | 主に触るファイル                                                                                           | 完了条件                                       |
| ---------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 内容の欄         | 見出しを「内容」にして必須にし、一番上へ移す。検証とエラーの順 | `features/payments/ui/payment-form-fields.tsx`、`features/payments/model/payment-form.ts`                  | 試験計画の「内容の欄」が通る                   |
| 精算の履歴       | 日付の見出し、時刻、まとめた支払いの内容と金額                 | `features/settlement/ui/settlement-history.tsx`、`app/globals.css`                                         | 試験計画の「精算の履歴」が通る                 |
| 既存の試験の直し | 「用途」の文字や欄の順に頼っている試験を新しい形に合わせる     | `apps/web/tests/payments-screens.test.tsx`、`apps/web/tests/settlement-screens.test.tsx`ほか               | `npm test`が通る                               |

## 確かめ方

`npm run lint`、`npm run type-check`、`npm test`。`npm run build`はクラウドの環境ではNext.jsの版の脆弱性の検査で止まるので、結果を報告に書く。マージしたら結合検証環境に出し、スマートフォンの幅（375px）で支払いの記録と精算の履歴を見る。

## リスク

- 内容を必須にすると、今の試験で内容を入れずに保存している所が止まる。試験では内容を入れてから保存するように直し、送る本文の期待には`label`を足す。
- 精算の履歴の日付は端末の時刻で区切る。記録一覧と同じ決め方なので、二つの画面で日付がずれない。

## 戻し方

PRを戻す（revertのPRを作る）。APIとDBを変えないので、データの直しは要らない。

## 文書の更新

- `docs/glossary.md`に「用途」があれば「内容」に直す（無ければ足さない）。
- 契約の`label`の説明（`packages/contracts/src/finance.ts`の「用途」）は契約の言葉なので変えない。
