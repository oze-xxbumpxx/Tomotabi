import type { Pool } from "pg";
import type { BoundedText } from "../../../common/domain/bounded-text.js";
import type { UserId } from "../../../common/domain/user-id.js";
import type {
  IdentityWriter,
  RenameResult,
} from "../adapter/outbound/identity-writer.js";

export class PgIdentityWriter implements IdentityWriter {
  constructor(private readonly pool: Pool) {}

  async rename(userId: UserId, name: BoundedText): Promise<RenameResult> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      // 相手の行はロックしない。二人が同じ瞬間に互いの名前へ変えることは
      // 使い方として起きない（設計書「バックエンド設計」）。
      const partners = await client.query<{ name: string }>(
        `SELECT u.name FROM identity.allowed_google_accounts a
           JOIN identity.users u ON u.id = a.user_id
          WHERE a.enabled AND a.user_id <> $1`,
        [userId],
      );
      if (partners.rows.some((row) => row.name.trim() === name)) {
        await client.query("ROLLBACK");
        return "same-as-partner";
      }
      const updated = await client.query(
        "UPDATE identity.users SET name = $2, updated_at = now() WHERE id = $1",
        [userId, name],
      );
      await client.query("COMMIT");
      return updated.rowCount === 0 ? "not-found" : "renamed";
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
