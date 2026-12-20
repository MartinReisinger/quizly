import { hashPassword } from 'better-auth/crypto'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { emailOTP } from 'better-auth/plugins/email-otp'
import { passkey, getAuthenticatorName } from '@better-auth/passkey'
import { createHmac, randomBytes, randomInt } from 'node:crypto'
import { authDatabase, schema } from './auth-db.js'
import { avatarHues } from './library.js'
import { sendCode } from './mail.js'

// Names a passkey after the password manager that stores it. Apple Passwords reports an all-zero
// AAGUID, so on Apple devices an anonymous passkey is attributed to it.
export function passkeyName(aaguid, userAgent = '') {
  const known = getAuthenticatorName(aaguid)
  if (known) return known
  const anonymous = !aaguid || /^[0-]+$/.test(aaguid)
  return anonymous && /iPhone|iPad|Macintosh/.test(userAgent) ? 'Apple Passwords' : 'Passkey'
}
export const origin = process.env.BETTER_AUTH_URL || 'https://quizly.at'
const host = new URL(origin).hostname
const routes = new Set([
  '/sign-in/email',
  '/password',
  '/request-password-reset',
  '/reset-password',
  '/email-otp/send-verification-otp',
  '/sign-in/email-otp',
  '/passkey/generate-register-options',
  '/passkey/verify-registration',
  '/passkey/generate-authenticate-options',
  '/passkey/verify-authentication',
  '/passkey/list-user-passkeys',
  '/passkey/delete-passkey',
  '/passkey/update-passkey',
])

export function createAuth(db, deliver = sendCode) {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || secret.length < 32) throw Error('Set BETTER_AUTH_SECRET')
  const digest = (value) => createHmac('sha256', secret).update(value).digest('hex')
  const auth = betterAuth({
    appName: 'Quizly',
    baseURL: origin,
    secret,
    database: drizzleAdapter(authDatabase(db), { provider: 'sqlite', schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 15,
      resetPasswordTokenExpiresIn: 900,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }, request) =>
        deliver(user.email, token, request?.headers.get('accept-language')?.startsWith('de'), origin),
    },
    session: { expiresIn: 60 * 86400, updateAge: 86400, freshAge: 900 },
    advanced: {
      useSecureCookies: origin.startsWith('https:'),
      ipAddress: { ipAddressHeaders: ['x-real-ip'] },
    },
    rateLimit: { enabled: true, window: 60, max: 60 },
    plugins: [
      emailOTP({
        expiresIn: 300,
        allowedAttempts: 5,
        storeOTP: { hash: async (otp) => digest(otp) },
        sendVerificationOTP: ({ email, otp }, ctx) =>
          deliver(email, otp, ctx.request.headers.get('accept-language')?.startsWith('de')),
      }),
      passkey({
        rpID: host,
        rpName: 'Quizly',
        origin,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      }),
    ],
  })
  const hit = db.prepare(`INSERT INTO auth_limits VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits`)
  function allowed(key, limit, seconds) {
    return hit.get(digest(key), Date.now() + seconds * 1000).hits <= limit
  }
  // Passkeys added before provider naming were all called Quizly. Rename those with a known AAGUID.
  for (const key of db.prepare("SELECT id,aaguid FROM auth_passkey WHERE name='Quizly'").all()) {
    const name = getAuthenticatorName(key.aaguid)
    if (name) db.prepare('UPDATE auth_passkey SET name=? WHERE id=?').run(name, key.id)
  }
  let hashing = 0
  async function handle(request) {
    const path = new URL(request.url).pathname.slice('/api/auth'.length)
    const reject = (status) => Response.json({ message: 'Request rejected' }, { status })
    if (!routes.has(path)) return reject(404)
    if (request.method === 'POST' && request.headers.get('origin') !== origin) return reject(403)
    const ip = request.headers.get('x-real-ip')
    db.prepare('DELETE FROM auth_limits WHERE until <= ?').run(Date.now())
    if (!allowed('ip:' + ip, 90, 60)) return reject(429)
    if (['/password', '/sign-in/email', '/reset-password'].includes(path)) {
      if (request.method !== 'POST') return reject(405)
      const body = await request.json().catch(() => null)
      const password = path === '/reset-password' ? body?.newPassword : body?.password
      if (typeof password !== 'string' || password.length > 128 || !password) return reject(400)
      if (!allowed('password:' + ip, 20, 900) || hashing >= 2) return reject(429)
      hashing++
      try {
        if (path === '/reset-password') {
          if (typeof body.token !== 'string' || password.length < 15) return reject(400)
          return await auth.handler(
            new Request(request.url, {
              method: 'POST',
              headers: request.headers,
              body: JSON.stringify({ token: body.token, newPassword: password }),
            }),
          )
        }
        if (path === '/sign-in/email') {
          const email = typeof body.email === 'string' && body.email.trim().toLowerCase()
          if (!email || email.length > 254) return reject(400)
          if (!allowed('login:' + email, 10, 900)) return reject(429)
          return await auth.handler(
            new Request(request.url, {
              method: 'POST',
              headers: request.headers,
              body: JSON.stringify({ email, password }),
            }),
          )
        }
        if (password.length < 15) return reject(400)
        const session = await auth.api.getSession({ headers: request.headers })
        if (!session?.user.emailVerified) return reject(401)
        const id = session.session.id
        const claim = db.prepare(
          'DELETE FROM password_setup WHERE sessionId=? AND expiresAt>? RETURNING sessionId',
        )
        if (!claim.get(id, Date.now())) return reject(403)
        const hash = await hashPassword(password)
        const user = session.user.id
        const now = Date.now()
        db.exec('BEGIN IMMEDIATE')
        try {
          if (!db.prepare('SELECT 1 FROM auth_session WHERE id=? AND expiresAt>?').get(id, now)) {
            db.exec('ROLLBACK')
            return reject(401)
          }
          db.prepare(
            `INSERT INTO auth_account(id,userId,providerId,accountId,password,createdAt,updatedAt)
            VALUES(?,?,'credential',?,?,?,?) ON CONFLICT(userId,providerId)
            DO UPDATE SET password=excluded.password,updatedAt=excluded.updatedAt`,
          ).run(crypto.randomUUID(), user, user, hash, now, now)
          db.prepare('DELETE FROM auth_session WHERE userId=? AND id<>?').run(user, id)
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
        return Response.json({ success: true })
      } finally {
        hashing--
      }
    }
    const reset = path === '/request-password-reset'
    if (path.endsWith('-otp') || reset) {
      if (request.method !== 'POST') return reject(405)
      const body = await request
        .clone()
        .json()
        .catch(() => null)
      if (typeof body?.email !== 'string' || body.email.length > 254) return reject(400)
      const email = body.email.trim().toLowerCase()
      const send = reset || path.startsWith('/email-otp/')
      if (!reset && send && body.type !== 'sign-in') return reject(400)
      if (!send && !/^[0-9]{6}$/.test(body.otp)) return reject(400)
      if (
        send &&
        (!allowed('sends:' + ip, 15, 3600) ||
          !allowed('cool:' + email, 1, 60) ||
          !allowed('mail:' + email, 5, 3600) ||
          !allowed('total', 200, 3600))
      )
        return reject(429)
      if (!send && !allowed('verify:' + email, 12, 900)) return reject(429)
      if (!reset && db.prepare('SELECT 1 FROM auth_user WHERE email=?').get(email)) {
        const session = await auth.api.getSession({ headers: request.headers })
        if (session?.user.email !== email) {
          return send ? Response.json({ success: true }) : reject(400)
        }
      }
      const data = reset ? { email } : send ? { email, type: 'sign-in' } : { email, otp: body.otp }
      request = new Request(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify(data),
      })
    }
    const result = await auth.handler(request)
    if (path === '/passkey/verify-registration' && result.ok) {
      const { id, aaguid } = await result.clone().json()
      db.prepare('UPDATE auth_passkey SET name=? WHERE id=?').run(
        passkeyName(aaguid, request.headers.get('user-agent') ?? ''),
        id,
      )
    }
    if (path === '/sign-in/email-otp' && result.ok) {
      const { token } = await result.clone().json()
      db.prepare('INSERT INTO password_setup SELECT id,? FROM auth_session WHERE token=?').run(
        Date.now() + 300000,
        token,
      )
    }
    return result
  }
  async function current(headers, res) {
    const { response, headers: cookies } = await auth.api.getSession({ headers, returnHeaders: true })
    if (!response?.user.emailVerified) return
    for (const cookie of cookies.getSetCookie()) res.appendHeader('Set-Cookie', cookie)
    const { id, email } = response.user
    // Public authors and named sharing must never expose an email address.
    db.prepare('INSERT INTO users(id,name) VALUES(?,?) ON CONFLICT(id) DO NOTHING').run(
      id,
      'Q' + randomBytes(6).toString('hex'),
    )
    db.prepare('UPDATE users SET hue=? WHERE id=? AND hue IS NULL').run(
      avatarHues[randomInt(avatarHues.length)],
      id,
    )
    const { name, hue } = db.prepare('SELECT name,hue FROM users WHERE id=?').get(id)
    // Accounts must add a passkey or password before using the app; email codes alone are not enough.
    const secured = !!db
      .prepare(
        `SELECT 1 WHERE EXISTS(SELECT 1 FROM auth_passkey WHERE userId=?1)
           OR EXISTS(SELECT 1 FROM auth_account WHERE userId=?1 AND password IS NOT NULL)`,
      )
      .get(id)
    return { id, email, name, hue, secured }
  }
  return { handle, current, api: auth.api }
}
