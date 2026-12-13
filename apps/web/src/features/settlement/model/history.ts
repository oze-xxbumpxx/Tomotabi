import type { Settlement } from "../api/settlement-api";

/**
 * 精算の履歴を、作られた日（端末の日付。`YYYY-MM-DD`）ごとに区切る。
 * 受け取った順（連番の新しい順）を保ったまま、続く同じ日の精算を1つにまとめる。
 * 日の決め方は記録一覧（records/model/record-view.tsの`dayKeyOf`）と同じにして、
 * 二つの画面で日付がずれないようにする。日時を読めない精算は日付を空にする。
 */
export function groupSettlementsByDay(
  settlements: Settlement[],
): { day: string; settlements: Settlement[] }[] {
  const groups: { day: string; settlements: Settlement[] }[] = [];
  for (const settlement of settlements) {
    const day = localDayKeyOf(settlement.createdAt);
    const last = groups[groups.length - 1];
    if (last !== undefined && last.day === day) {
      last.settlements.push(settlement);
    } else {
      groups.push({ day, settlements: [settlement] });
    }
  }
  return groups;
}

function localDayKeyOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** ISO日時の時刻を`9:20`の形にする（端末のローカル時刻）。読めなければ空。 */
export function localTimeOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
}
