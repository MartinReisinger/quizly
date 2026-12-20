import test from 'node:test'
import assert from 'node:assert/strict'
import { open, deleteAccount, avatarHues } from './library.js'
import { createAuth, origin, passkeyName } from './auth.js'
import { signInMail } from './mail.js'

process.env.BETTER_AUTH_SECRET = crypto.randomUUID()
test('only a verified, single-use email code creates an account', async () => {
  const db = open(':memory:')
  let code
  const auth = createAuth(db, async (_, otp) => {
    code = otp
  })
  const email = 'learner@example.org'
  const send = '/email-otp/send-verification-otp'
  const verify = '/sign-in/email-otp'
  const post = (path, data, source = origin) =>
    auth.handle(
      new Request(origin + '/api/auth' + path, {
        method: 'POST',
        headers: { origin: source, 'content-type': 'application/json', 'x-real-ip': '127.0.0.1' },
        body: JSON.stringify({ email, ...data }),
      }),
    )
  assert.equal((await post('/sign-up/email')).status, 404)
  assert.equal((await post(send, { type: 'sign-in' }, 'https://example.org')).status, 403)
  assert.equal((await post(send, { type: 'forget-password' })).status, 400)
  const sent = await post(send, { type: 'sign-in' })
  assert.equal(sent.status, 200, await sent.text())
  assert.match(code, /^\d{6}$/)
  assert.equal(db.prepare('SELECT * FROM auth_user').get(), undefined)
  assert.equal((await post(send, { type: 'sign-in' })).status, 429)
  assert.equal((await post(verify, { otp: code === '123456' ? '012345' : '123456' })).ok, false)
  const result = await post(verify, { otp: code })
  assert.equal(result.status, 200, await result.text())
  const cookie = result.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /Max-Age=/i)
  const headers = new Headers({ cookie: cookie.split(';')[0] })
  const user = await auth.current(headers, { appendHeader() {} })
  assert.equal(user.email, email)
  assert.ok(!user.name.includes('learner'))
  assert.ok(avatarHues.includes(user.hue))
  assert.equal(user.secured, false)
  assert.equal((await auth.current(headers, { appendHeader() {} })).hue, user.hue)
  assert.equal((await post(verify, { otp: code })).ok, false)
  const password = 'correct long test phrase'
  const setup = () =>
    auth.handle(
      new Request(origin + '/api/auth/password', {
        method: 'POST',
        headers: { origin, cookie: headers.get('cookie'), 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      }),
    )
  assert.equal((await setup()).status, 200)
  assert.equal((await auth.current(headers, { appendHeader() {} })).secured, true)
  assert.equal((await setup()).status, 403)
  assert.equal((await post('/sign-in/email', { password: 'wrong' })).status, 401)
  const login = await post('/sign-in/email', { password })
  assert.equal(login.status, 200, await login.text())
  assert.equal(db.prepare('SELECT count(*) n FROM auth_user').get().n, 1)
  db.exec('DELETE FROM auth_limits')
  const before = code
  await post(send, { type: 'sign-in' })
  assert.equal(code, before)
  db.exec('DELETE FROM auth_limits')
  const recovery = await post('/request-password-reset', {})
  assert.equal(recovery.status, 200, await recovery.text())
  assert.notEqual(code, before)
  const reset = { token: code, newPassword: 'a different password' }
  assert.equal((await post('/reset-password', reset)).status, 200)
  assert.equal((await post('/reset-password', reset)).ok, false)
  assert.equal(await auth.api.getSession({ headers }), null)
  assert.equal((await post('/sign-in/email', { password: reset.newPassword })).status, 200)
  deleteAccount(db, user.id)
  assert.equal(await auth.api.getSession({ headers }), null)
  db.close()
})

test('localized code remains contiguous in both mail formats', () => {
  for (const de of [true, false]) {
    const mail = signInMail('012345', de)
    assert.match(mail.html, /012345/)
    assert.match(mail.html, /prefers-color-scheme/)
    assert.match(mail.text, /012345/)
  }
})

test('recovery mail places the one-use token in the URL fragment in both formats', () => {
  for (const de of [true, false]) {
    const mail = signInMail('token123', de, 'https://quizly.at')
    assert.ok(mail.text.includes('https://quizly.at/#reset=token123'))
    assert.ok(mail.html.includes('href="https://quizly.at/#reset=token123"'))
    assert.ok(!mail.subject.includes('token123'))
  }
})

test('passkeys are named after their password manager', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0'
  assert.equal(passkeyName('ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4', windows), 'Google Password Manager')
  assert.equal(passkeyName('bada5566-a7aa-401f-bd96-45619a55120d', iphone), '1Password')
  assert.equal(passkeyName('00000000-0000-0000-0000-000000000000', iphone), 'Apple Passwords')
  assert.equal(passkeyName('00000000-0000-0000-0000-000000000000', windows), 'Passkey')
  assert.equal(passkeyName(undefined, windows), 'Passkey')
})
