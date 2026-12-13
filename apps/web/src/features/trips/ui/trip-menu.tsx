"use client";

import {
  ArrowsClockwise,
  Bell,
  CaretRight,
  Flag,
  FlagCheckered,
  PencilSimple,
  SignOut,
  UserCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Trip } from "@tomotabi/contracts";
import type { PendingRequestCheck } from "@/shared/browser/use-pending-request-check";
import { formatTripPeriod } from "@/shared/lib/local-date";
import { ConflictNotice } from "@/shared/ui/state/conflict";
import { SaveUnknown } from "@/shared/ui/state/save-unknown";
import { StorageUnavailable } from "@/shared/ui/state/storage-unavailable";
import { useOnlineStatus } from "@/shared/ui/state/use-online-status";
import { Sheet } from "@/shared/ui/sheet";
import { StatusText } from "@/shared/ui/status-text";
import { startTripDraft } from "../api/trips-api";
import type { TripSave } from "../model/trip-save";
import { TRIP_STATUS_LABEL, TripStatusBadge } from "./trip-status-badge";

type MenuItemProps = {
  icon: ReactNode;
  label: string;
  note?: string | null;
  disabled?: boolean;
  onClick: () => void;
};

function MenuItem({ icon, label, note, disabled, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      className="menu-item"
      onClick={onClick}
      disabled={disabled === true}
    >
      <span className="menu-item-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="menu-item-main">
        <span className="menu-item-label">{label}</span>
        {note !== null && note !== undefined && (
          <span className="menu-item-sub">{note}</span>
        )}
      </span>
      <CaretRight
        size={16}
        weight="bold"
        className="menu-item-caret"
        aria-hidden="true"
      />
    </button>
  );
}

function StartStateBlock({
  start,
  onReload,
}: {
  start: TripSave;
  /** 読み直せたらtrue。失敗したらfalseで、拒否の状態を残す。 */
  onReload: () => Promise<boolean>;
}) {
  const state = start.state;
  switch (state.status) {
    case "saving":
      return <StatusText>開始しています</StatusText>;
    case "rejected":
      // 拒否のあとは同じ版で再送しない。読み直した最新の版で送り直す。
      return (
        <div className="menu-status">
          <StatusText tone="error">
            {state.httpStatus === 428
              ? "最新の内容を読み込めませんでした。"
              : "開始できませんでした。"}
          </StatusText>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              // 再取得に失敗したら拒否の状態とボタンを残す。
              void onReload().then((reloaded) => {
                if (reloaded) {
                  start.backToEditing();
                }
              });
            }}
          >
            もう一度読み込む
          </button>
        </div>
      );
    case "unknown":
      return (
        <SaveUnknown
          onConfirm={() => void start.confirmWithSameRequest()}
        />
      );
    case "storage-unavailable":
      return <StorageUnavailable />;
    case "conflict":
      return (
        <StartConflict start={start} />
      );
    default:
      return null;
  }
}

function StartConflict({ start }: { start: TripSave }) {
  const state = start.state;
  if (state.status !== "conflict") {
    return null;
  }
  if (state.latestFailed) {
    return (
      <div className="menu-status">
        <StatusText tone="error">最新の内容を取得できませんでした。</StatusText>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void start.reloadLatest()}
        >
          再試行
        </button>
      </div>
    );
  }
  if (state.latest === null) {
    return <StatusText>読み込み中です</StatusText>;
  }
  const latestStatus = state.latest.data.status;
  return (
    <ConflictNotice
      rows={[
        {
          label: "状態",
          mine: "旅行中",
          latest: latestStatus === "traveling" ? null : TRIP_STATUS_LABEL[latestStatus],
        },
      ]}
      onSaveMine={() => void start.saveMineOverLatest()}
      onUseLatest={() => start.backToEditing()}
    />
  );
}

/**
 * 旅行のメニュー（16）。シートの見出しは旅行名、期間と状態バッジを付ける。
 * 「旅行を開始する」の状態遷移はシートの中に出す（結果不明は同じ要求で確認）。
 * 「旅行を終了する」は確認ダイアログ（17）を呼び出し側が開く。
 * 開始の保留が残っていれば「保存されたか確認できません」と送り直しの
 * ボタンを出し、開始の項目だけは押せなくする（ほかの操作は止めない）。
 */
export function TripMenu({
  trip,
  version,
  today,
  displayName,
  start,
  startPending,
  onReload,
  onEdit,
  onRequestFinish,
  onSwitch,
  onRename,
  onSignOut,
  signOutPending,
  signOutFailure,
  onClose,
}: {
  trip: Trip;
  version: string;
  /** 日本時間の今日（`YYYY-MM-DD`）。状態の印の「開始待ち」の判定に使う。 */
  today: string | null;
  displayName: string | null;
  start: TripSave;
  /** 「旅行を開始する」の保留の照合結果（再読み込みつき）。 */
  startPending: { check: PendingRequestCheck; reload: () => void };
  /**
   * 開始が拒否されたときの「もう一度読み込む」。画面のデータを
   * 読み直す（TanStack Queryのrefetch）。読み直せたらtrueを返し、
   * 版が新しくなる。失敗したらfalseで、拒否の状態を残す。
   */
  onReload: () => Promise<boolean>;
  onEdit: () => void;
  onRequestFinish: () => void;
  onSwitch: () => void;
  /** 「名前を変更」。呼び出し側が名前を直すシートを開く。 */
  onRename: () => void;
  onSignOut: () => void;
  signOutPending: boolean;
  /** ログアウトの失敗。通知を止められなかったときは文を変える（F-62）。 */
  signOutFailure: "generic" | "push-stop" | null;
  onClose: () => void;
}) {
  const online = useOnlineStatus();

  const startInFlight =
    start.state.status !== "editing" && start.state.status !== "succeeded";
  const pendingFound = startPending.check.status === "found";

  return (
    <Sheet title={trip.name} onClose={onClose}>
      <div className="menu-trip-meta">
        <span className="trip-header-period tabular-nums">
          {formatTripPeriod(trip.startsOn, trip.endsOn)}
        </span>
        <TripStatusBadge
          status={trip.status}
          startsOn={trip.startsOn}
          today={today}
        />
      </div>
      {/* 書き込み中・結果不明は StartStateBlock が確認を出すので、
          保留の確認は編集待ち（editing / succeeded）のあいだだけ出す。 */}
      {!startInFlight && pendingFound && (
        <SaveUnknown
          onConfirm={() => {
            if (startPending.check.status !== "found") {
              return;
            }
            void start
              .confirmRequest(startPending.check.record)
              .then(startPending.reload);
          }}
        />
      )}
      {!startInFlight && startPending.check.status === "unavailable" && (
        <StorageUnavailable />
      )}
      {startInFlight ? (
        <StartStateBlock start={start} onReload={onReload} />
      ) : (
        <div className="menu-card">
          <MenuItem
            icon={<PencilSimple size={22} />}
            label="旅行名と期間を変更"
            onClick={onEdit}
          />
          {trip.status === "planning" && (
            <MenuItem
              icon={<Flag size={22} />}
              label="旅行を開始する"
              disabled={!online || startPending.check.status !== "none"}
              onClick={() => void start.submit(startTripDraft(trip.id, version))}
            />
          )}
          {trip.status === "traveling" && (
            <MenuItem
              icon={<FlagCheckered size={22} />}
              label="旅行を終了する"
              note="終了後も記録・編集・精算はできます"
              onClick={onRequestFinish}
            />
          )}
          <MenuItem
            icon={<ArrowsClockwise size={22} />}
            label="旅行を切り替え"
            onClick={onSwitch}
          />
          <MenuItem
            icon={<UserCircle size={22} />}
            label="名前を変更"
            disabled={displayName === null}
            onClick={onRename}
          />
          {/* 「この端末の通知」はログアウトの上。設定の画面へ移り、
              fromに今の旅行のホームを付ける。 */}
          <Link
            className="menu-item"
            href={`/settings/notifications?from=${encodeURIComponent(`/trips/${trip.id}/home`)}`}
          >
            <span className="menu-item-icon" aria-hidden="true">
              <Bell size={22} />
            </span>
            <span className="menu-item-main">
              <span className="menu-item-label">この端末の通知</span>
            </span>
            <CaretRight
              size={16}
              weight="bold"
              className="menu-item-caret"
              aria-hidden="true"
            />
          </Link>
          {/* ログアウトはほかの項目から離す。divを挟むと
              .menu-item + .menu-item の区切り線が外れ、sepが境界を担う。 */}
          <div className="menu-sep" aria-hidden="true" />
          <MenuItem
            icon={<SignOut size={22} />}
            label="ログアウト"
            note={
              displayName !== null ? `${displayName} としてログイン中` : null
            }
            disabled={signOutPending}
            onClick={onSignOut}
          />
        </div>
      )}
      {signOutFailure !== null && (
        <StatusText tone="error">
          {signOutFailure === "push-stop"
            ? "通知を止められませんでした。もう一度お試しください。この端末に通知が届かなくなった場合は、設定から有効にし直してください"
            : "ログアウトできませんでした。もう一度お試しください。"}
        </StatusText>
      )}
      {!online && (
        <StatusText>オフラインのため開始・終了の操作はできません。</StatusText>
      )}
    </Sheet>
  );
}
