import { DatabaseSync } from 'node:sqlite'
import { chmodSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import {
  InvalidGrantError,
  InvalidRequestError
} from '@modelcontextprotocol/sdk/server/auth/errors.js'

const hash = (value) => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(32).toString('base64url')
const hour = 3600,
  day = 24 * hour,
  lifetime = 90 * day
export function openStore(dir, port) {
  process.umask(0o077)
  const file = new URL('oauth-' + port + '.sqlite', dir)
  const db = new DatabaseSync(file)
  if (process.platform !== 'win32') chmodSync(file, 0o600)
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS binding(id INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS clients(id TEXT PRIMARY KEY, metadata TEXT NOT NULL, expiry INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tokens(digest TEXT PRIMARY KEY, client TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, expiry INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS expiry_idx ON tokens(expiry);
  `)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const now = Math.floor(Date.now() / 1000)
      db.prepare('DELETE FROM tokens WHERE expiry<=?').run(now)
      db.prepare('DELETE FROM clients WHERE expiry<=?').run(now)
      const result = fn(now)
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  return {
    register(c) {
      return transaction((now) => {
        if (db.prepare('SELECT count(*) n FROM clients').get().n >= 512)
          throw new InvalidRequestError('Registration capacity exceeded')
        // Only retain the fields required for client authentication and redirects.
        const { client_id, client_secret, redirect_uris, token_endpoint_auth_method } = c
        db.prepare('INSERT INTO clients VALUES(?,?,?)').run(
          client_id,
          JSON.stringify({ client_id, client_secret, redirect_uris, token_endpoint_auth_method }),
          now + day
        )
        return c
      })
    },
    client(id) {
      const row = db
        .prepare('SELECT metadata FROM clients WHERE id=? AND expiry>unixepoch()')
        .get(id)
      return row && JSON.parse(row.metadata)
    },
    grant({ client_id: id }, previous) {
      return transaction((now) => {
        if (
          previous !== undefined &&
          !db
            .prepare("DELETE FROM tokens WHERE kind='refresh' AND digest=? AND client=?")
            .run(hash(previous), id).changes
        )
          throw new InvalidGrantError()
        if (!db.prepare('UPDATE clients SET expiry=? WHERE id=?').run(now + lifetime, id).changes)
          throw new InvalidGrantError()
        const access_token = secret(),
          refresh_token = secret()
        const insert = db.prepare('INSERT INTO tokens VALUES(?,?,?,?)')
        insert.run(hash(access_token), id, 'access', now + hour)
        insert.run(hash(refresh_token), id, 'refresh', now + lifetime)
        return { access_token, refresh_token, token_type: 'Bearer', expires_in: hour, scope: 'mcp' }
      })
    },
    close() {
      db.close()
    },
    accepts(token) {
      return (
        token &&
        !!db
          .prepare("SELECT 1 FROM tokens WHERE digest=? AND kind='access' AND expiry>unixepoch()")
          .get(hash(token))
      )
    },
    bind(policy) {
      transaction(() => {
        const digest = hash(policy)
        if (
          db.prepare('SELECT fingerprint FROM binding WHERE id=1').get()?.fingerprint !== digest
        ) {
          db.exec('DELETE FROM clients')
          db.prepare('INSERT OR REPLACE INTO binding VALUES(1,?)').run(digest)
        }
      })
    },
    linked(policy) {
      if (
        db.prepare('SELECT fingerprint FROM binding WHERE id=1').get()?.fingerprint !== hash(policy)
      )
        return false
      return !!db
        .prepare("SELECT 1 FROM tokens WHERE kind='refresh' AND expiry>unixepoch() LIMIT 1")
        .get()
    },
    revokeAll() {
      transaction(() => db.exec('DELETE FROM clients'))
    }
  }
}
