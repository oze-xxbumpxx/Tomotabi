import type { BoundedText } from "../../../../common/domain/bounded-text.js";
import type { UserId } from "../../../../common/domain/user-id.js";

export const IDENTITY_WRITER = Symbol("IDENTITY_WRITER");

export type RenameResult = "renamed" | "same-as-partner" | "not-found";

export interface IdentityWriter {
  /**
   * 本人の名前を変える。許可リストの有効な相手の名前（前後の空白を除く）と
   * 同じときは変えずに`same-as-partner`を返す。
   */
  rename(userId: UserId, name: BoundedText): Promise<RenameResult>;
}
