import { createHash, randomBytes } from "node:crypto";
import { chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Problem } from "./problem.mjs";

export const hash = value => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");

function normalized(value) {
  if (Array.isArray(value)) return value.map(normalized);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalized(value[key])]));
  }
  return value;
}

export function openStore(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ":memory:") chmodSync(path, 0o600);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
      number INTEGER NOT NULL, effective_at TEXT, data TEXT NOT NULL,
      UNIQUE (document_id, number)
    );
    CREATE INDEX IF NOT EXISTS versions_by_document ON versions(document_id, number DESC);
    CREATE INDEX IF NOT EXISTS effective_by_document ON versions(document_id, effective_at DESC);
    CREATE TABLE IF NOT EXISTS publications (
      slug TEXT NOT NULL, version_id TEXT NOT NULL REFERENCES versions(id),
      published_at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (slug, version_id)
    );
    CREATE TABLE IF NOT EXISTS participants (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS identities (
      issuer TEXT NOT NULL, subject TEXT NOT NULL, participant_id TEXT NOT NULL REFERENCES participants(id),
      PRIMARY KEY (issuer, subject)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      key TEXT PRIMARY KEY, participant_id TEXT NOT NULL REFERENCES participants(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS one_use (
      key TEXT PRIMARY KEY, kind TEXT NOT NULL, expires INTEGER NOT NULL, data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS retries (
      scope TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (scope, key)
    );
    CREATE TABLE IF NOT EXISTS document_audit (
      event TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id),
      version_id TEXT REFERENCES versions(id), actor_id TEXT NOT NULL, sponsor_id TEXT, at TEXT NOT NULL
    );
  `);

  const get = (sql, ...params) => db.prepare(sql).get(...params);
  const all = (sql, ...params) => db.prepare(sql).all(...params);
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const data = row => row && JSON.parse(row.data);
  const transaction = fn => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  };

  return {
    get, all, run, data, transaction,
    setting(id, initial) {
      run("INSERT OR IGNORE INTO settings VALUES (?, ?)", id, JSON.stringify(initial));
      return data(get("SELECT data FROM settings WHERE id = ?", id));
    },
    idempotent(scope, key, input, operation) {
      return transaction(() => {
        const fingerprint = hash(JSON.stringify(normalized(input)));
        const previous = get("SELECT fingerprint, data FROM retries WHERE scope = ? AND key = ?", scope, key);
        if (previous) {
          if (previous.fingerprint !== fingerprint) {
            throw new Problem(409, "idempotency_conflict", "This key was used for a different request.");
          }
          return data(previous);
        }
        const result = operation();
        run("INSERT INTO retries VALUES (?, ?, ?, ?)", scope, key, fingerprint, JSON.stringify(result));
        return result;
      });
    },
    putIntent(kind, payload, lifetime) {
      const key = token();
      const now = Date.now();
      run("DELETE FROM one_use WHERE expires <= ?", now);
      run("INSERT INTO one_use VALUES (?, ?, ?, ?)", hash(key), kind, now + lifetime, JSON.stringify(payload));
      return key;
    },
    takeIntent(kind, key, browser) {
      if (!key || !browser) return undefined;
      const keyHash = hash(key);
      return transaction(() => {
        const row = get("SELECT data FROM one_use WHERE key = ? AND kind = ? AND expires > ?", keyHash, kind, Date.now());
        const payload = data(row);
        if (!payload || payload.browser !== hash(browser)) return undefined;
        run("DELETE FROM one_use WHERE key = ?", keyHash);
        return payload;
      });
    },
    close: () => db.close(),
  };
}
