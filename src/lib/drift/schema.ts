import type { PoolClient } from "pg";
import { initialTerms } from "./keywords.ts";

// Serialized by the CMS bootstrap transaction. A reply belongs to one catch.
export async function initBottles(db: PoolClient) {
  await db.query(`
 CREATE TABLE IF NOT EXISTS lake_letters (
 id uuid PRIMARY KEY, parent uuid REFERENCES lake_letters(id) ON DELETE CASCADE,
 owner text NOT NULL, nonce uuid NOT NULL, UNIQUE(owner,nonce), UNIQUE(parent,owner),
 body text NOT NULL CHECK(char_length(body)<=180),
 shore text NOT NULL, seal text NOT NULL, locale text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','live','reported','hidden','withdrawn')),
 version int NOT NULL DEFAULT 1, hops int NOT NULL DEFAULT 0 CHECK(hops BETWEEN 0 AND 5),
 created timestamptz NOT NULL DEFAULT now()
 );
 ALTER TABLE lake_letters ADD COLUMN IF NOT EXISTS rule_version integer;
 CREATE TABLE IF NOT EXISTS lake_bottle_rules (
 id integer PRIMARY KEY CHECK (id=1), version integer NOT NULL, terms text[] NOT NULL CHECK(cardinality(terms)>0)
 );
 CREATE TABLE IF NOT EXISTS lake_bottle_hits (
 day date NOT NULL, kind text NOT NULL CHECK(kind IN ('cast','reply')),
 reason text NOT NULL CHECK(reason IN ('keyword','contact')), term text NOT NULL, total integer NOT NULL,
 PRIMARY KEY(day,kind,reason,term)
 );
 CREATE INDEX IF NOT EXISTS lake_letters_drift ON lake_letters(locale,id)
   WHERE parent IS NULL AND status='live' AND hops<5;
 CREATE INDEX IF NOT EXISTS lake_letters_owner ON lake_letters(owner,created DESC) WHERE parent IS NULL;
 CREATE INDEX IF NOT EXISTS lake_letters_desk ON lake_letters(status,created);
 CREATE TABLE IF NOT EXISTS lake_catches (
 letter uuid NOT NULL REFERENCES lake_letters(id) ON DELETE CASCADE,
 catcher text NOT NULL, nonce uuid NOT NULL, shore text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(letter,catcher), UNIQUE(catcher,nonce)
 );
 CREATE INDEX IF NOT EXISTS lake_catches_book ON lake_catches(catcher,created DESC);
 CREATE TABLE IF NOT EXISTS lake_flags (
 letter uuid NOT NULL REFERENCES lake_letters(id) ON DELETE CASCADE,
 reporter text NOT NULL, PRIMARY KEY(letter, reporter)
 );
 `);
  await db.query(
    "INSERT INTO lake_bottle_rules(id,version,terms) VALUES(1,1,$1) ON CONFLICT DO NOTHING",
    [initialTerms],
  );
}
