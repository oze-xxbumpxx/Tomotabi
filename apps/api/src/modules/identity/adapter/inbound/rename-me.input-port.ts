import type { Me } from "@tomotabi/contracts";
import type { UserId } from "../../../../common/domain/user-id.js";

export const RENAME_ME_INPUT_PORT = Symbol("RENAME_ME_INPUT_PORT");

export interface RenameMeInputPort {
  /**
   * 本人の名前を変え、変えたあとの本人情報を返す。同じ名前の設定し直しも成功する。
   * 利用者が見つからないときはnullを返す。
   * @throws 空白だけ・20コードポイント超は422 VALIDATION_FAILED（空の文字列は契約の検証で400）。
   * @throws 相手と同じ名前は422 DISPLAY_NAME_SAME_AS_PARTNER。
   */
  execute(
    userId: UserId,
    displayName: string,
    sessionExpiresAt: Date,
  ): Promise<Me | null>;
}
