"use client";

import { useQueryClient } from "@tanstack/react-query";
import { DISPLAY_NAME_MAX_LENGTH } from "@tomotabi/contracts";
import { useRef, useState, type FormEvent } from "react";
import { boundedTextLength } from "@/shared/lib/text-length";
import { Sheet } from "@/shared/ui/sheet";
import { useOnlineStatus } from "@/shared/ui/state/use-online-status";
import { StatusText } from "@/shared/ui/status-text";
import type { ApiFailure } from "@/shared/api/api-failure";
import { renameMe } from "../api/me-api";
import { ME_QUERY_KEY } from "../model/use-me";

function inputError(name: string): string | null {
  const length = boundedTextLength(name);
  if (length === 0) {
    return "名前を入力してください";
  }
  if (length > DISPLAY_NAME_MAX_LENGTH) {
    return `名前は${DISPLAY_NAME_MAX_LENGTH}文字までにしてください`;
  }
  return null;
}

function failureMessage(failure: ApiFailure): string {
  if (
    failure.kind === "http" &&
    failure.code === "DISPLAY_NAME_SAME_AS_PARTNER"
  ) {
    return "相手と同じ名前にはできません";
  }
  if (failure.kind === "http" && failure.code === "VALIDATION_FAILED") {
    return `名前は1〜${DISPLAY_NAME_MAX_LENGTH}文字で入力してください`;
  }
  return "保存できませんでした。もう一度お試しください。";
}

/**
 * 旅行のメニューの「名前を変更」から開くシート。保存に成功したら
 * ログイン中の人の情報を返ってきた値で置き換え、名前を出すほかの取得を取り直す
 * （名前は取得のたびにDBから読むため）。
 */
export function DisplayNameSheet({
  currentName,
  onClose,
  onSaved,
  onSessionExpired,
}: {
  currentName: string;
  onClose: () => void;
  /** 保存に成功したとき。呼び出し側はシートを閉じてトーストを出す。 */
  onSaved: () => void;
  /** 401。呼び出し側がログインが切れたときの画面に替える。 */
  onSessionExpired: () => void;
}) {
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = inputError(name);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (invalid !== null) {
      return;
    }
    const trimmed = name.trim();
    if (trimmed === currentName) {
      onClose();
      return;
    }
    setError(null);
    setSaving(true);
    const result = await renameMe(trimmed);
    setSaving(false);
    if (result.isOk()) {
      queryClient.setQueryData(ME_QUERY_KEY, result.value);
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== ME_QUERY_KEY[0],
      });
      onSaved();
      return;
    }
    const failure = result.error;
    if (failure.kind === "http" && failure.status === 401) {
      onSessionExpired();
      return;
    }
    setError(failureMessage(failure));
  };

  return (
    <Sheet
      title="名前を変更"
      onClose={onClose}
      closable={!saving}
      initialFocus={inputRef}
      footer={
        <button
          type="submit"
          form="display-name-form"
          className="btn-ink sheet-footer-button"
          disabled={!online || saving || invalid !== null}
        >
          {saving ? "保存中" : "保存する"}
        </button>
      }
    >
      <form
        id="display-name-form"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <div className="field">
          <label className="field-label" htmlFor="display-name">
            名前
          </label>
          <input
            id="display-name"
            ref={inputRef}
            className="field-input"
            type="text"
            autoComplete="nickname"
            value={name}
            readOnly={saving}
            data-locked={saving ? "true" : undefined}
            aria-describedby="display-name-note"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <p id="display-name-note" className="plan-field-hint">
            {DISPLAY_NAME_MAX_LENGTH}文字まで。相手と同じ名前にはできません
          </p>
        </div>
        {invalid !== null ? (
          <p className="field-error">{invalid}</p>
        ) : (
          error !== null && <StatusText tone="error">{error}</StatusText>
        )}
      </form>
    </Sheet>
  );
}
