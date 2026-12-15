// Evaluated in the running application container so it uses the application's pg client.
const { Client } = require("pg");
const client = new Client({connectionString:process.env.DATABASE_URL});
async function run() {
  await client.connect();
  try {
    await client.query("SET lock_timeout = '10s'");
    await client.query("SET idle_in_transaction_session_timeout = '240s'");
    await client.query("SELECT pg_advisory_lock(816274, 2)");
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows:[meta] } = await client.query("SELECT pg_export_snapshot() AS snapshot, current_database() AS db");
    if (meta.db !== "actify_blog") throw new Error();
    const counts = Object.create(null);
    const { rows } = await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    for (const {tablename:name} of rows) {
      if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error();
      counts[name] = Number((await client.query('SELECT count(*) AS n FROM public."' + name + '"')).rows[0].n);
    }
    const media = (await client.query("SELECT * FROM public.media ORDER BY id")).rows;
    process.stdout.write(JSON.stringify({snapshot:meta.snapshot, media, counts}) + "\n");
    // Commit after pg_dump imports the snapshot. The advisory lock is session-scoped.
    for await (const line of require("node:readline").createInterface({input:process.stdin})) {
      if (line !== "commit") throw new Error();
      await client.query("COMMIT");
    }
  } finally {
    await client.end();
  }
}
run().then(() => process.exit(0), () => process.exit(1));
