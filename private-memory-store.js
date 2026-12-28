"use strict";
// The private user's memory in their account (PostgreSQL), so every device they log in on shares it.
// Without a database, or while it cannot be reached, the notes stay in the browser and move here later.
const { clean } = require("./profile-memory.js");

const url = () => String(process.env.PRIVATE_DATABASE_URL || process.env.ORG_DATABASE_URL || process.env.DATABASE_URL || "").trim();
const configured = () => !!url();

function connect() {
  const { Pool } = require("pg");
  const u = new URL(url());
  const internal = !u.hostname.includes(".") || ["127.0.0.1", "localhost"].includes(u.hostname);
  const ssl = process.env.DATABASE_SSL === "off" || internal ? false
    : { rejectUnauthorized: true, ...(process.env.DATABASE_SSL_CA ? { ca: process.env.DATABASE_SSL_CA } : {}) };
  // pg lets these URL options replace the TLS settings above.
  for (const k of ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"]) u.searchParams.delete(k);
  const pool = new Pool({ connectionString: u.toString(), ssl, max: 2, connectionTimeoutMillis: 3000, query_timeout: 5000 });
  pool.on("error", () => console.error("private memory: database connection unavailable"));
  return pool;
}

function createStore(makePool = connect) {
  let pool, ready;
  async function db() {
    pool ||= makePool();
    ready ||= pool.query(`CREATE TABLE IF NOT EXISTS talk_private_memory(id int PRIMARY KEY CHECK (id = 1), notes jsonb NOT NULL);
      ALTER TABLE talk_private_memory ENABLE ROW LEVEL SECURITY;
      INSERT INTO talk_private_memory VALUES (1, '[]') ON CONFLICT DO NOTHING`).catch((err) => { ready = null; throw err; });
    await ready;
    return pool;
  }
  // edit(notes) returns { notes, ... }. The row is locked, so two changes at once cannot lose one.
  async function change(edit) {
    const client = await (await db()).connect();
    let broken;
    try {
      await client.query("BEGIN");
      const row = (await client.query("SELECT notes FROM talk_private_memory WHERE id = 1 FOR UPDATE")).rows[0];
      const out = edit(clean(row.notes));
      await client.query("UPDATE talk_private_memory SET notes = $1 WHERE id = 1", [JSON.stringify(clean(out.notes))]);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK").catch((e) => { broken = e; });
      throw err;
    } finally { client.release(broken); }
  }
  const read = async () => clean((await (await db()).query("SELECT notes FROM talk_private_memory WHERE id = 1")).rows[0]?.notes);
  // Notes a browser kept before the account had a database join the account.
  const load = (local) => (local.length ? change((notes) => ({ notes: clean([...notes, ...local]) })).then((r) => r.notes) : read());
  return { change, read, load };
}

module.exports = { createStore, configured, ...createStore() };
