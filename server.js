import { sendError } from './src/monitoring.js'
import { createServer } from 'node:http'
import { createAuth, origin } from './auth.js'
import { createReadStream, statSync, readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { open, library, save, check, deleteAccount, rename, setHue } from './library.js'
import { importQuizlet } from './quizlet-import.js'
import { heatmapPreview } from './heatmap-preview.js'
const { DB = './quizly.sqlite', PORT = 3000 } = process.env
if (!process.env.RESEND_API_KEY) throw Error('Set RESEND_API_KEY')
const db = open(DB)
const files = new Set(readdirSync('dist', { recursive: true }))
const auth = createAuth(db)
const heatmapTemplate = readFileSync('dist/heatmap-preview.html', 'utf8')
createServer(async (req, res) => {
  const url = new URL(req.url, origin)
  const path = url.pathname
  const json = (data, status = 200) =>
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' https://umami.martindev.at https://glitchtip.martindev.at; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  let failure
  res.once('finish', () => {
    if (res.statusCode >= 500) sendError(failure, path.startsWith('/api/auth/') ? 'auth' : path === '/api' ? 'library' : 'server', true)
  })
  try {
    const preview = heatmapPreview(path)
    if (preview && (req.method === 'GET' || req.method === 'HEAD')) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors https://umami.martindev.at; base-uri 'none'; form-action 'none'",
      )
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(heatmapTemplate.replace('HEATMAP_CONTENT', () => preview))
    }
    if (path === '/health') return json({ ok: true })
    const headers = new Headers()
    for (const key of [
      'cookie',
      'origin',
      'user-agent',
      'accept-language',
      'content-type',
      'sec-fetch-site',
    ]) {
      if (req.headers[key]) headers.set(key, req.headers[key])
    }
    // Caddy appends the connecting peer. Ignore any earlier client-supplied entries.
    const ip = req.headers['x-forwarded-for']?.split(',').at(-1).trim()
    headers.set('x-real-ip', process.env.TRUST_PROXY === '1' && ip ? ip : req.socket.remoteAddress)
    if (path.startsWith('/api/auth/')) {
      check(url.origin === origin && ['GET', 'POST'].includes(req.method))
      check(!headers.has('sec-fetch-site') || headers.get('sec-fetch-site') === 'same-origin')
      let body
      if (req.method === 'POST') {
        check(headers.get('content-type')?.split(';')[0] === 'application/json')
        body = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          body += part
          check(body.length <= 65536)
        }
      }
      const result = await auth.handle(new Request(url, { method: req.method, headers, body }))
      for (const cookie of result.headers.getSetCookie()) res.appendHeader('Set-Cookie', cookie)
      res.writeHead(result.status, { 'Content-Type': 'application/json' }).end(await result.text())
      return
    }
    if (path === '/api') {
      const user = await auth.current(headers, res)
      const link = url.searchParams.get('link')
      if (req.method === 'GET') {
        if (url.searchParams.get('identity') === '1') return json({ user: user ?? null })
        return json({
          user,
          items: library(db, user?.id, link, url.searchParams.getAll('saved')),
          prefs: user
            ? Object.fromEntries(
                db
                  .prepare('SELECT * FROM prefs WHERE user=?')
                  .all(user.id)
                  .map((r) => [r.key, JSON.parse(r.data)]),
              )
            : {},
        })
      }
      if (!user) return json({}, 401)
      check(
        req.method === 'POST' &&
          req.headers.origin === origin &&
          req.headers['content-type'] === 'application/json',
      )
      let raw = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        raw += part
        check(raw.length <= 8000000, 'Set too large')
      }
      let body
      try {
        body = JSON.parse(raw)
      } catch {
        check(false, 'Invalid JSON')
      }
      check(body?.user === user.id, 'Account changed')
      const current = await auth.current(headers, res)
      check(current?.id === user.id, 'Account changed')
      if (body.quizlet !== undefined) {
        if (!current.secured) return json({}, 403)
        return json(importQuizlet(db, current.id, body.quizlet))
      }
      if (body.deleteAccount === true || body.logout) {
        const result = await auth.api.signOut({ headers, returnHeaders: true })
        for (const cookie of result.headers.getSetCookie()) res.appendHeader('Set-Cookie', cookie)
        if (body.deleteAccount === true) {
          deleteAccount(db, user.id)
          return json({ deleted: true })
        }
        return json({})
      }
      if (body.username !== undefined) return json({ name: rename(db, user.id, body.username) })
      if (body.avatarHue !== undefined) return json({ hue: setHue(db, user.id, body.avatarHue) })
      if (body.key) {
        check(/^(settings|example|(?:draft:)?[a-f0-9-]{36})$/.test(body.key))
        if (body.key.startsWith('draft:') && body.value === null) {
          db.prepare(
            "DELETE FROM prefs WHERE user=? AND key=? AND (? IS NULL OR json_extract(data,'$.revision')=?)",
          ).run(user.id, body.key, body.expected ?? null, body.expected ?? null)
          return json({})
        }
        db.prepare('INSERT OR REPLACE INTO prefs VALUES(?,?,?)').run(
          user.id,
          body.key,
          JSON.stringify(body.value),
        )
        return json({})
      }
      const version = save(db, user.id, body)
      return json({ version }, version === null ? 409 : 200)
    }
    if (/^\/tts\/(en|de|es|fr|it|pt|nl)\/[a-zA-Z0-9_-]+\.(onnx|bin|json|txt)$/.test(path)) {
      const file = (process.env.MODELS || '/models') + path.slice(4)
      const info = statSync(file, { throwIfNoEntry: false })
      if (!info?.isFile()) return json({}, 404)
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': info.size })
      const stream = createReadStream(file)
      res.on('close', () => stream.destroy())
      stream.on('error', () => res.destroy()).pipe(res)
      return
    }
    const file = path === '/' ? 'index.html' : path.slice(1)
    const mime = {
      '.html': 'text/html',
      '.txt': 'text/plain; charset=utf-8',
      '.xml': 'application/xml; charset=utf-8',
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.wasm': 'application/wasm',
      '.css': 'text/css',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
      '.webmanifest': 'application/manifest+json',
    }[extname(file)]
    if (!files.has(file) || !mime) return json({}, 404)
    res.writeHead(200, { 'Content-Type': mime }).end(readFileSync('dist/' + file))
  } catch (e) {
    failure = e
    if (!e.status) console.error('Request failed', path, e.code ?? e.name)
    json({ error: e.status ? e.message : 'Request failed' }, e.status ?? 500)
  }
}).listen(PORT)
