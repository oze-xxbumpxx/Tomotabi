import { describe, expect, it } from "vitest";
import type { BoundedText } from "../../src/common/domain/bounded-text";
import { UserId } from "../../src/common/domain/user-id";
import { ApiError } from "../../src/common/http/api-error";
import type {
  IdentityWriter,
  RenameResult,
} from "../../src/modules/identity/adapter/outbound/identity-writer";
import { RenameMeUseCase } from "../../src/modules/identity/usecase/rename-me.usecase";

const USER_ID = UserId.parse("550e8400-e29b-41d4-a716-446655440000");
const EXPIRES_AT = new Date("2026-12-20T00:00:00.000Z");

function writer(result: RenameResult = "renamed"): IdentityWriter & {
  calls: BoundedText[];
} {
  const calls: BoundedText[] = [];
  return {
    calls,
    rename: async (_userId, name) => {
      calls.push(name);
      return result;
    },
  };
}

async function expectApiError(
  promise: Promise<unknown>,
  code: string,
): Promise<void> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
  expect((error as ApiError).status).toBe(422);
}

describe("RenameMeUseCase", () => {
  it("renames and returns the new display name", async () => {
    const identities = writer();
    const useCase = new RenameMeUseCase(identities);

    await expect(
      useCase.execute(USER_ID, "みおちゃん", EXPIRES_AT),
    ).resolves.toEqual({
      user: { id: USER_ID, displayName: "みおちゃん" },
      sessionExpiresAt: "2026-12-20T00:00:00.000Z",
    });
    expect(identities.calls).toEqual(["みおちゃん"]);
  });

  it("trims surrounding spaces before saving", async () => {
    const identities = writer();
    const me = await new RenameMeUseCase(identities).execute(
      USER_ID,
      "  みお　",
      EXPIRES_AT,
    );
    expect(identities.calls).toEqual(["みお"]);
    expect(me?.user.displayName).toBe("みお");
  });

  it.each(["", "   ", "　"])(
    "rejects a blank name %j without writing",
    async (value) => {
      const identities = writer();
      await expectApiError(
        new RenameMeUseCase(identities).execute(USER_ID, value, EXPIRES_AT),
        "VALIDATION_FAILED",
      );
      expect(identities.calls).toEqual([]);
    },
  );

  it("accepts 20 characters and rejects 21", async () => {
    const identities = writer();
    const useCase = new RenameMeUseCase(identities);
    await expect(
      useCase.execute(USER_ID, "あ".repeat(20), EXPIRES_AT),
    ).resolves.not.toBeNull();
    await expectApiError(
      useCase.execute(USER_ID, "あ".repeat(21), EXPIRES_AT),
      "VALIDATION_FAILED",
    );
    expect(identities.calls).toHaveLength(1);
  });

  it("counts emoji by code point", async () => {
    const identities = writer();
    const name = "🍣".repeat(20);
    expect(name.length).toBe(40);
    await expect(
      new RenameMeUseCase(identities).execute(USER_ID, name, EXPIRES_AT),
    ).resolves.not.toBeNull();
  });

  it("rejects the partner's name", async () => {
    await expectApiError(
      new RenameMeUseCase(writer("same-as-partner")).execute(
        USER_ID,
        "あおい",
        EXPIRES_AT,
      ),
      "DISPLAY_NAME_SAME_AS_PARTNER",
    );
  });

  it("returns null when the user is not found", async () => {
    await expect(
      new RenameMeUseCase(writer("not-found")).execute(
        USER_ID,
        "みお",
        EXPIRES_AT,
      ),
    ).resolves.toBeNull();
  });
});
