export type Me = {
  user: {
    id: string;
    displayName: string;
  };
  /** セッションの期限（ISO 8601）。要求ごとに延長はしない。 */
  sessionExpiresAt: string;
};

/** 名前の上限（前後の空白を除いたコードポイントの数）。 */
export const DISPLAY_NAME_MAX_LENGTH = 20;

/** `PATCH /api/me`の本文。 */
export type MeUpdate = {
  /** 前後の空白を除いて1〜20コードポイント。相手と同じ名前は422。 */
  displayName: string;
};
