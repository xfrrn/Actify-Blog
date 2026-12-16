import { Pool, type PoolClient } from "pg";
import { resolve } from "node:path";
import { initLake } from "./world/published.ts";
import { initStories } from "./lake-ai/source.ts";
import { initBottles } from "./drift/schema.ts";

export function dataDirectory() {
  return resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || ".data");
}

const state = globalThis as typeof globalThis & {
  actifyPg?: { url: string; pool: Pool; ready: Promise<void> };
};
export async function database() {
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error("Set DATABASE_URL to the PostgreSQL connection URL.");
  if (state.actifyPg && state.actifyPg.url !== url)
    throw new Error("Close the database pool before changing DATABASE_URL.");
  if (!state.actifyPg) {
    const pool = new Pool({
      connectionString: url,
      max: 8,
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
    });
    pool.on("error", () =>
      console.error(
        "PostgreSQL idle connection failed; the next request will reconnect.",
      ),
    );
    const ready = (async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // Serialize first-start schema creation across Next.js workers.
        await client.query("SELECT pg_advisory_xact_lock(816274, 1)");
        await client.query(`
    CREATE TABLE IF NOT EXISTS content (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('posts','projects')),
      slug TEXT NOT NULL, locked BOOLEAN NOT NULL DEFAULT FALSE, version INTEGER NOT NULL DEFAULT 1,
      data JSONB NOT NULL, published JSONB, deleted_at TEXT, updated_at TEXT NOT NULL,
      UNIQUE(kind, slug)
    );
    ALTER TABLE content ADD COLUMN IF NOT EXISTS reading_stats jsonb;
    CREATE TABLE IF NOT EXISTS site_config (
      id integer PRIMARY KEY CHECK (id=1), version integer NOT NULL, settings jsonb NOT NULL
    );
    CREATE TABLE IF NOT EXISTS revisions(
      id serial PRIMARY KEY,content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,
      locale text NOT NULL CHECK(locale IN ('zh','en')),version integer NOT NULL, reason text NOT NULL,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS revisions_lookup ON revisions(content_id,locale,id DESC);
    -- Keep publication history separate from editable snapshots and draft timestamps.
    DO $migration$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='content'::regclass
          AND attname='first_published' AND NOT attisdropped) THEN
        ALTER TABLE content ADD COLUMN first_published jsonb NOT NULL DEFAULT '{}';
        UPDATE content c SET first_published=history.times
        FROM (SELECT content_id,jsonb_object_agg(locale,first_at) AS times
          FROM (SELECT content_id,locale,min(created_at) AS first_at FROM revisions
            WHERE reason='publish' GROUP BY content_id,locale) firsts
          GROUP BY content_id) history
        WHERE c.id=history.content_id AND c.kind='posts';
      END IF;
    END $migration$;
    CREATE TABLE IF NOT EXISTS schedule(
      content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,locale text NOT NULL CHECK(locale IN ('zh','en')),
      due timestamptz NOT NULL,slug text NOT NULL,snapshot jsonb NOT NULL,error text, PRIMARY KEY(content_id,locale));
    CREATE INDEX IF NOT EXISTS schedule_due ON schedule(due) WHERE error IS NULL;
    CREATE TABLE IF NOT EXISTS readers(id serial PRIMARY KEY,email text NOT NULL UNIQUE,locale text NOT NULL,topic text NOT NULL DEFAULT '',subscribed boolean NOT NULL DEFAULT false);
    -- Existing readers have no reliable sign-up date. Do not backdate them to this migration.
    ALTER TABLE readers ADD COLUMN IF NOT EXISTS registered_at timestamptz;
    ALTER TABLE readers ADD COLUMN IF NOT EXISTS registration_pending boolean NOT NULL DEFAULT false;
    ALTER TABLE readers ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
    CREATE TABLE IF NOT EXISTS studio_owner(
      id integer PRIMARY KEY CHECK(id=1), reader_id integer REFERENCES readers(id) ON DELETE RESTRICT,
      generation integer NOT NULL DEFAULT 0, changed_at timestamptz,
      CHECK ((generation=0 AND reader_id IS NULL) OR (generation>0 AND reader_id IS NOT NULL)));
    ALTER TABLE studio_owner ADD COLUMN IF NOT EXISTS password_hash text;
    INSERT INTO studio_owner(id) VALUES(1) ON CONFLICT DO NOTHING;
    CREATE TABLE IF NOT EXISTS reader_challenges(
      ticket text PRIMARY KEY, proof text NOT NULL, tries int NOT NULL DEFAULT 0,
      expires timestamptz NOT NULL, locale text NOT NULL);
    ALTER TABLE reader_challenges ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'reader';
    CREATE INDEX IF NOT EXISTS reader_codes_expiry ON reader_challenges(expires);
    CREATE TABLE IF NOT EXISTS reader_mail(
      id integer PRIMARY KEY CHECK (id=1), version integer NOT NULL,
      sender text NOT NULL, secret text NOT NULL, enabled boolean NOT NULL DEFAULT false);
    CREATE TABLE IF NOT EXISTS reader_keys(hash text PRIMARY KEY,reader_id int NOT NULL REFERENCES readers(id) ON DELETE CASCADE,purpose text NOT NULL,expires timestamptz NOT NULL);
    CREATE TABLE IF NOT EXISTS reader_saves(reader_id int PRIMARY KEY REFERENCES readers(id) ON DELETE CASCADE,
      revision integer NOT NULL DEFAULT 1, profile jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS bookmarks(reader_id int NOT NULL REFERENCES readers(id) ON DELETE CASCADE,slug text NOT NULL,PRIMARY KEY(reader_id,slug));
    CREATE TABLE IF NOT EXISTS digests(reader_id int NOT NULL REFERENCES readers(id) ON DELETE CASCADE,week date NOT NULL,state text NOT NULL,PRIMARY KEY(reader_id,week));
    CREATE TABLE IF NOT EXISTS experiments(id serial PRIMARY KEY,version int NOT NULL DEFAULT 1,details jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS article_stats(content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,day date NOT NULL,event text NOT NULL,n integer NOT NULL,PRIMARY KEY(content_id,day,event));
    CREATE INDEX IF NOT EXISTS article_stats_day ON article_stats(day);
    CREATE TABLE IF NOT EXISTS comments(id serial PRIMARY KEY,content_id text NOT NULL REFERENCES content(id) ON DELETE CASCADE,locale text NOT NULL,author text NOT NULL,body text NOT NULL,parent int REFERENCES comments(id),created_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL DEFAULT 'pending');
    ALTER TABLE comments ADD COLUMN IF NOT EXISTS by_owner boolean NOT NULL DEFAULT false;
    CREATE INDEX IF NOT EXISTS comments_threads ON comments(content_id,locale,parent,id) WHERE status='published';
    CREATE INDEX IF NOT EXISTS comments_reader_days ON comments(created_at) WHERE status='published' AND NOT by_owner;
    CREATE INDEX IF NOT EXISTS comments_by_post ON comments(content_id,status,id);
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, pain_point TEXT NOT NULL, search_query TEXT NOT NULL DEFAULT '',
      locale TEXT NOT NULL CHECK(locale IN ('en','zh')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
      created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    );
    CREATE INDEX IF NOT EXISTS feedback_status_id ON feedback(status, id DESC);
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY, filename TEXT NOT NULL UNIQUE, name TEXT NOT NULL, mime TEXT NOT NULL,
      size INTEGER NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, created_at TEXT NOT NULL,
      storage TEXT NOT NULL DEFAULT 'local' CHECK(storage IN ('local','r2')), url TEXT NOT NULL DEFAULT ''
    );
    ALTER TABLE media ADD COLUMN IF NOT EXISTS alt text NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires BIGINT NOT NULL, credential TEXT NOT NULL);
    ALTER TABLE sessions ADD COLUMN IF NOT EXISTS grant_id uuid,
      ADD COLUMN IF NOT EXISTS grant_label text, ADD COLUMN IF NOT EXISTS grant_scope text,
      ADD COLUMN IF NOT EXISTS issued_ms bigint, ADD COLUMN IF NOT EXISTS last_used_ms bigint;
    CREATE UNIQUE INDEX IF NOT EXISTS sessions_grants ON sessions(grant_id) WHERE grant_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires BIGINT NOT NULL);
        `);
        await initLake(client);
        await initStories(client);
        await initBottles(client);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    })().catch(async (error) => {
      if (state.actifyPg?.pool === pool) delete state.actifyPg;
      await pool.end();
      throw error;
    });
    state.actifyPg = { url, pool, ready };
  }
  const connection = state.actifyPg;
  await connection.ready;
  return connection.pool;
}

export async function transaction<T>(
  run: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await (await database()).connect();
  try {
    await client.query("BEGIN");
    const value = await run(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDatabase() {
  const connection = state.actifyPg;
  delete state.actifyPg;
  if (connection) {
    await connection.ready.catch(() => {});
    if (!connection.pool.ended) await connection.pool.end();
  }
}
