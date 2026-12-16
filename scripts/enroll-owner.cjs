// Offline, first enrollment only. The operator supplies a locally derived
// verifier through a protected input stream. No network route imports this.
const { z } = require("zod");
async function enrollOwner(db, address, verifier) {
  const email = z.email().max(254).parse(address.trim().toLowerCase());
  if (!/^s1\$[0-9a-f]{32}\$[0-9a-f]{128}$/.test(verifier))
    throw Error("Invalid verifier");
  await db.query("BEGIN");
  try {
    const {
      rows: [owner],
    } = await db.query(
      "SELECT generation,reader_id FROM studio_owner WHERE id=1 FOR UPDATE",
    );
    if (!owner || owner.generation !== 0 || owner.reader_id !== null)
      throw Error("Owner already set");
    await db.query("SELECT pg_advisory_xact_lock(816276,2)");
    const {
      rows: [reader],
    } = await db.query(
      `INSERT INTO readers(email,locale,registration_pending) VALUES ($1,'zh',true)
      ON CONFLICT(email) DO UPDATE SET email=excluded.email WHERE readers.suspended_at IS NULL
      RETURNING id`,
      [email],
    );
    if (!reader) throw Error("Account unavailable");
    await db.query(
      "UPDATE studio_owner SET reader_id=$1,generation=1,changed_at=now(),password_hash=$2 WHERE id=1",
      [reader.id, verifier],
    );
    await db.query("DELETE FROM sessions");
    await db.query(
      "DELETE FROM reader_challenges WHERE purpose LIKE 'studio:%'",
    );
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
module.exports = { enrollOwner };
