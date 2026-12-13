import { useEffect, useRef } from "react";
import type {
  Participant,
  Settlement,
} from "../api/settlement-api";
import { formatLocalDate } from "@/shared/lib/local-date";
import { formatYen, yenFromDecimalString } from "@/shared/lib/yen";
import { paymentNameOf, transferLabel } from "../model/breakdown";
import { groupSettlementsByDay, localTimeOf } from "../model/history";

/**
 * 精算の履歴（新しい順）。作られた日ごとに見出しで区切り、各行は向き・金額・
 * 時刻と、取り消し済みならその印、その下にまとめた支払いの内容と金額を出す。
 * 0円の精算は「受け渡し不要として記録」と出す。戻し（REVERSAL）は金額を負で出す。
 * `focusSettlementId`（通知から開いた1件）が履歴にあれば、その行に
 * 枠を付けてスクロールする（F-52）。無ければふつうに出す。
 */
export function SettlementHistory({
  settlements,
  participants,
  focusSettlementId = null,
}: {
  settlements: Settlement[];
  participants: Participant[];
  focusSettlementId?: string | null;
}) {
  const focusRef = useRef<HTMLLIElement | null>(null);
  const hasFocus =
    focusSettlementId !== null &&
    settlements.some((settlement) => settlement.id === focusSettlementId);

  useEffect(() => {
    // 枠を付けた行が見える位置までスクロールする。まとめた支払いが多くて
    // 行が画面より高いときは、受け渡しの向きと金額が見えるように行の先頭に合わせる。
    const row = focusRef.current;
    if (row === null) {
      return;
    }
    row.scrollIntoView({
      block: row.offsetHeight > window.innerHeight ? "start" : "center",
    });
  }, [focusSettlementId, hasFocus]);

  return (
    <section className="settle-card">
      <h2 className="settle-card-title">精算の履歴</h2>
      {settlements.length === 0 ? (
        <p className="settle-empty-body">精算の履歴はまだありません</p>
      ) : (
        <div className="settle-history-days">
          {groupSettlementsByDay(settlements).map((group, index) => (
            <section
              className="settle-history-day"
              key={group.day === "" ? `unknown-${index}` : group.day}
            >
              {group.day !== "" && (
                <h3 className="settle-history-day-label">
                  {formatLocalDate(group.day)}
                </h3>
              )}
              <ul className="settle-rows">
                {group.settlements.map((settlement) => {
                  const cancelled = settlement.cancellation !== null;
                  const focused =
                    hasFocus && settlement.id === focusSettlementId;
                  return (
                    <li
                      aria-current={focused ? "true" : undefined}
                      className={
                        focused
                          ? "settle-row-static settle-row-focused"
                          : "settle-row-static"
                      }
                      key={settlement.id}
                      ref={focused ? focusRef : null}
                    >
                      <div className="settle-row-main">
                        <span
                          className={
                            cancelled
                              ? "settle-row-title settle-row-title-cancelled"
                              : "settle-row-title"
                          }
                        >
                          {settlement.transfer.requiresTransfer
                            ? transferLabel(settlement.transfer, participants)
                            : "受け渡し不要として記録"}
                        </span>
                        <span className="settle-row-sub tabular-nums">
                          {localTimeOf(settlement.createdAt)}
                        </span>
                        {settlement.items.length > 0 && (
                          <ul className="settle-history-items">
                            {settlement.items.map((item) => {
                              const reversal = item.kind === "REVERSAL";
                              const amount =
                                yenFromDecimalString(item.payment.amountYen) ??
                                0n;
                              return (
                                <li
                                  className="settle-history-item"
                                  key={`${item.payment.id}-${item.kind}`}
                                >
                                  <span className="settle-history-item-name">
                                    {paymentNameOf(item.payment)}
                                    {reversal ? " · 取り消しの戻し" : ""}
                                  </span>
                                  <span className="settle-history-item-amount tabular-nums">
                                    {formatYen(reversal ? -amount : amount)}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                      {cancelled && (
                        <span className="settle-row-note">取り消し済み</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
