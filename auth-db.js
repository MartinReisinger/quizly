import { drizzle } from 'drizzle-orm/sqlite-proxy'
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

const id = () => text().primaryKey()
const date = () => integer({ mode: 'timestamp_ms' })
const timestamps = () => ({ createdAt: date(), updatedAt: date() })
const user = sqliteTable('auth_user', {
  id: id(),
  name: text(),
  email: text().unique(),
  emailVerified: integer({ mode: 'boolean' }),
  image: text(),
  ...timestamps(),
})
const userId = () => text().references(() => user.id, { onDelete: 'cascade' })
const session = sqliteTable('auth_session', {
  id: id(),
  userId: userId(),
  token: text().unique(),
  expiresAt: date(),
  ipAddress: text(),
  userAgent: text(),
  ...timestamps(),
})
const account = sqliteTable('auth_account', {
  id: id(),
  userId: userId(),
  accountId: text(),
  providerId: text(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: date(),
  refreshTokenExpiresAt: date(),
  scope: text(),
  password: text(),
  ...timestamps(),
})
const verification = sqliteTable('auth_verification', {
  id: id(),
  identifier: text(),
  value: text(),
  expiresAt: date(),
  ...timestamps(),
})
const passkey = sqliteTable('auth_passkey', {
  id: id(),
  userId: userId(),
  name: text(),
  publicKey: text(),
  credentialID: text().unique(),
  counter: integer(),
  deviceType: text(),
  backedUp: integer({ mode: 'boolean' }),
  transports: text(),
  createdAt: date(),
  aaguid: text(),
})
export const schema = { user, session, account, verification, passkey }

export function authDatabase(db) {
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS auth_user(id TEXT PRIMARY KEY, name TEXT, email TEXT UNIQUE NOT NULL,
      emailVerified INTEGER, image TEXT, createdAt INTEGER, updatedAt INTEGER);
    CREATE TABLE IF NOT EXISTS auth_session(id TEXT PRIMARY KEY, userId TEXT REFERENCES auth_user ON DELETE CASCADE,
      token TEXT UNIQUE, expiresAt INTEGER, ipAddress TEXT, userAgent TEXT, createdAt INTEGER, updatedAt INTEGER);
    CREATE TABLE IF NOT EXISTS auth_account(id TEXT PRIMARY KEY, userId TEXT REFERENCES auth_user ON DELETE CASCADE,
      accountId TEXT, providerId TEXT, accessToken TEXT, refreshToken TEXT, idToken TEXT, accessTokenExpiresAt INTEGER,
      refreshTokenExpiresAt INTEGER, scope TEXT, password TEXT, createdAt INTEGER, updatedAt INTEGER);
    CREATE TABLE IF NOT EXISTS auth_verification(id TEXT PRIMARY KEY, identifier TEXT, value TEXT,
      expiresAt INTEGER, createdAt INTEGER, updatedAt INTEGER);
    CREATE TABLE IF NOT EXISTS auth_passkey(id TEXT PRIMARY KEY, userId TEXT REFERENCES auth_user ON DELETE CASCADE,
      name TEXT, publicKey TEXT, credentialID TEXT UNIQUE, counter INTEGER, deviceType TEXT,
      backedUp INTEGER, transports TEXT, createdAt INTEGER, aaguid TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS credential_user ON auth_account(userId, providerId);
    CREATE TABLE IF NOT EXISTS password_setup(sessionId TEXT PRIMARY KEY REFERENCES auth_session ON DELETE CASCADE,
      expiresAt INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_user ON auth_session(userId);
    CREATE INDEX IF NOT EXISTS verification_identifier ON auth_verification(identifier);
    CREATE INDEX IF NOT EXISTS passkey_user ON auth_passkey(userId);
    CREATE TABLE IF NOT EXISTS auth_limits(bucket TEXT PRIMARY KEY, until INTEGER, hits INTEGER);
  `)
  // Use the same Node SQLite connection as library deletion and its transaction.
  return drizzle(async (sql, params, method) => {
    const statement = db.prepare(sql)
    if (method === 'run') return statement.run(...params)
    statement.setReturnArrays(true)
    return { rows: method === 'get' ? statement.get(...params) : statement.all(...params) }
  })
}
