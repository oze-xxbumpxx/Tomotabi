import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { Auth } from "better-auth";
import type { TestHelpers } from "better-auth/plugins";
import { testUtils } from "better-auth/plugins";
import type { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../src/app.module";
import { closePool, getPool } from "../../src/infrastructure/database/pool";
import { createAuth } from "../../src/modules/identity/infrastructure/better-auth";
import {
  createRoles,
  migrateAsMigrator,
  startPostgres,
  type TestDatabase,
} from "../support/database";
import { createHttpTestApp } from "../support/nest-app";

const ORIGIN = "http://localhost:3000";

const AUTH_ENV = {
  DATABASE_URL: "",
  PUBLIC_APP_ORIGIN: ORIGIN,
  BETTER_AUTH_SECRET: "test-secret-for-db-tests-only",
  GOOGLE_CLIENT_ID: "test-google-client-id",
  GOOGLE_CLIENT_SECRET: "test-google-client-secret",
};

let db: TestDatabase;
let app: NestExpressApplication;
let auth: Auth;
let testHelpers: TestHelpers;
let runtimePool: Pool;
let hinataId: string;
let aoiId: string;
let hinataCookie: string;

function http() {
  return request(app.getHttpServer());
}

function rename(body: unknown, cookie: string | null = hinataCookie) {
  const req = http().patch("/api/me").set("Origin", ORIGIN);
  if (cookie !== null) {
    req.set("Cookie", cookie);
  }
  return req.send(body as object);
}

async function insertParticipant(
  slot: number,
  name: string,
  email: string,
  sub: string,
): Promise<string> {
  const result = await db.admin.query<{ id: string }>(
    "INSERT INTO identity.users (name, email, email_verified) VALUES ($1, $2, TRUE) RETURNING id",
    [name, email],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error("user insert failed");
  }
  await db.admin.query(
    "INSERT INTO identity.accounts (account_id, provider_id, user_id) VALUES ($1, 'google', $2)",
    [sub, id],
  );
  await db.admin.query(
    `INSERT INTO identity.allowed_google_accounts (slot, user_id, google_sub, enabled)
     VALUES ($1, $2, $3, TRUE)`,
    [slot, id, sub],
  );
  return id;
}

async function nameOf(userId: string): Promise<string> {
  const result = await db.admin.query<{ name: string }>(
    "SELECT name FROM identity.users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.name ?? "";
}

async function setName(userId: string, name: string): Promise<void> {
  await db.admin.query("UPDATE identity.users SET name = $2 WHERE id = $1", [
    userId,
    name,
  ]);
}

async function login(userId: string): Promise<string> {
  const result = await testHelpers.login({ userId });
  const cookie = result.headers.get("cookie");
  if (cookie === null) {
    throw new Error("login did not produce a cookie header");
  }
  return cookie;
}

beforeAll(async () => {
  db = await startPostgres();
  await createRoles(db);
  await migrateAsMigrator(db);

  AUTH_ENV.DATABASE_URL = db.urlFor("app_runtime");
  for (const [key, value] of Object.entries(AUTH_ENV)) {
    process.env[key] = value;
  }
  runtimePool = getPool();
  auth = createAuth(
    {
      baseURL: ORIGIN,
      secret: AUTH_ENV.BETTER_AUTH_SECRET,
      googleClientId: AUTH_ENV.GOOGLE_CLIENT_ID,
      googleClientSecret: AUTH_ENV.GOOGLE_CLIENT_SECRET,
      useSecureCookies: false,
    },
    runtimePool,
    { plugins: [testUtils()] },
  );
  testHelpers = ((await auth.$context) as unknown as { test: TestHelpers })
    .test;
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = await createHttpTestApp(moduleRef, auth);

  hinataId = await insertParticipant(
    0,
    "ひなた",
    "hinata@example.test",
    "sub-0",
  );
  aoiId = await insertParticipant(1, "あおい", "aoi@example.test", "sub-1");
  hinataCookie = await login(hinataId);
}, 120_000);

beforeEach(async () => {
  await setName(hinataId, "ひなた");
  await setName(aoiId, "あおい");
  await db.admin.query(
    "UPDATE identity.allowed_google_accounts SET enabled = TRUE",
  );
});

afterAll(async () => {
  await app?.close();
  await closePool();
  await db?.stop();
  for (const key of Object.keys(AUTH_ENV)) {
    delete process.env[key];
  }
});

describe("PATCH /api/me", () => {
  it("renames only the signed-in user and GET /api/me returns the new name", async () => {
    const response = await rename({ displayName: " ひなっち " });

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body.user).toEqual({
      id: hinataId,
      displayName: "ひなっち",
    });
    expect(await nameOf(hinataId)).toBe("ひなっち");
    expect(await nameOf(aoiId)).toBe("あおい");

    const me = await http().get("/api/me").set("Cookie", hinataCookie);
    expect(me.body.user.displayName).toBe("ひなっち");
  });

  it("accepts the current name again", async () => {
    const response = await rename({ displayName: "ひなた" });
    expect(response.status).toBe(200);
    expect(await nameOf(hinataId)).toBe("ひなた");
  });

  it("rejects the partner's name and keeps the current one", async () => {
    const response = await rename({ displayName: "あおい " });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("DISPLAY_NAME_SAME_AS_PARTNER");
    expect(await nameOf(hinataId)).toBe("ひなた");
  });

  it("does not compare with a disabled partner", async () => {
    await db.admin.query(
      "UPDATE identity.allowed_google_accounts SET enabled = FALSE WHERE user_id = $1",
      [aoiId],
    );
    const response = await rename({ displayName: "あおい" });
    expect(response.status).toBe(200);
    expect(await nameOf(hinataId)).toBe("あおい");
  });

  it("rejects names over 20 characters with 422", async () => {
    const response = await rename({ displayName: "あ".repeat(21) });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe("VALIDATION_FAILED");
    expect(await nameOf(hinataId)).toBe("ひなた");
  });

  it.each([{}, { displayName: "みお", email: "x@example.test" }])(
    "rejects a malformed body %j with 400",
    async (body) => {
      const response = await rename(body);
      expect(response.status).toBe(400);
      expect(await nameOf(hinataId)).toBe("ひなた");
    },
  );

  it("requires the Origin header", async () => {
    const response = await http()
      .patch("/api/me")
      .set("Cookie", hinataCookie)
      .send({ displayName: "ひなっち" });
    expect(response.status).toBe(403);
    expect(await nameOf(hinataId)).toBe("ひなた");
  });

  it("requires a session", async () => {
    const response = await rename({ displayName: "ひなっち" }, null);
    expect(response.status).toBe(401);
    expect(await nameOf(hinataId)).toBe("ひなた");
  });
});
