import type { Me, MeUpdate } from "@tomotabi/contracts";
import type { ResultAsync } from "neverthrow";
import type { ApiFailure } from "@/shared/api/api-failure";
import { callApi } from "@/shared/api/api-result";
import {
  getMe as requestGetMe,
  renameMe as requestRenameMe,
} from "@/shared/api/generated/auth";
import {
  GetMeResponse,
  RenameMeResponse,
} from "@/shared/api/generated/auth.zod";

export function getMe(): ResultAsync<Me, ApiFailure> {
  return callApi(requestGetMe(), GetMeResponse);
}

/**
 * 自分の名前を変える。同じ名前を送り直しても結果は変わらないので、
 * 結果がわからないときはそのままもう一度送ってよい（Idempotency-Keyは付けない）。
 */
export function renameMe(displayName: string): ResultAsync<Me, ApiFailure> {
  const body: MeUpdate = { displayName };
  return callApi(requestRenameMe(body), RenameMeResponse);
}
