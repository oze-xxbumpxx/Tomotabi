import { DISPLAY_NAME_MAX_LENGTH, type Me } from "@tomotabi/contracts";
import { BoundedText } from "../../../common/domain/bounded-text.js";
import type { UserId } from "../../../common/domain/user-id.js";
import { ApiError } from "../../../common/http/api-error.js";
import type { RenameMeInputPort } from "../adapter/inbound/rename-me.input-port.js";
import type { IdentityWriter } from "../adapter/outbound/identity-writer.js";

function parseDisplayName(value: string): BoundedText {
  try {
    return BoundedText.parse(value, DISPLAY_NAME_MAX_LENGTH);
  } catch {
    throw new ApiError({
      code: "VALIDATION_FAILED",
      status: 422,
      message: `displayName must be 1-${DISPLAY_NAME_MAX_LENGTH} characters`,
    });
  }
}

export class RenameMeUseCase implements RenameMeInputPort {
  constructor(private readonly identities: IdentityWriter) {}

  async execute(
    userId: UserId,
    displayName: string,
    sessionExpiresAt: Date,
  ): Promise<Me | null> {
    const name = parseDisplayName(displayName);
    const result = await this.identities.rename(userId, name);
    if (result === "not-found") {
      return null;
    }
    if (result === "same-as-partner") {
      throw new ApiError({
        code: "DISPLAY_NAME_SAME_AS_PARTNER",
        status: 422,
        message: "displayName must differ from the partner's name",
      });
    }
    return {
      user: { id: userId, displayName: name },
      sessionExpiresAt: sessionExpiresAt.toISOString(),
    };
  }
}
