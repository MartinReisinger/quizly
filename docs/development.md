# Development

[Back to README](../README.md)

## Setup

Use Node.js 24 and pnpm 11.6.0.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm build
pnpm start
```

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_URL` | Public origin. Use `http://localhost:3000` locally. Defaults to `https://quizly.at`. |
| `BETTER_AUTH_SECRET` | Random secret, for example from `openssl rand -hex 32` |
| `RESEND_API_KEY` | Sends sign-in codes. Local sign-ups send real email. |
| `DB` | SQLite file. Defaults to `./quizly.sqlite`. |
| `PORT` | Defaults to `3000` |
| `MODELS` | Voice model directory. Defaults to `/models`. |
| `TRUST_PROXY` | Set to `1` only behind Caddy. See [deployment](deployment.md). |

`pnpm verify` runs the tests with `node --test` and builds the app. Tests inject their own email
delivery and never send mail.

## Code layout

The server is plain `node:http` with `node:sqlite`, so it has few dependencies to maintain.

| Path | Role |
| --- | --- |
| `server.js` | HTTP server, API routes, static files and voice models |
| `auth.js`, `auth-db.js` | Better Auth setup, rate limits and its SQLite tables |
| `library.js` | Sets, folders, access rules, usernames and account deletion |
| `mail.js` | Sign-in and reset email |
| `worker.js` | Generates the service worker after the Vite build |
| `src/store.js` | IndexedDB state, offline queue and sync |
| `src/App.vue` | Screens, onboarding, settings and sheets |
| `src/Study.vue`, `src/study.js` | Flashcards, Learn and spaced repetition |
| `src/Editor.vue` | Set editor, import and export |
| `src/speech.js`, `src/tts/` | Voice downloads and the text-to-speech worker |

## Voice models

The server serves voice models from a read-only mirror. Populate it with Python 3 and curl:

```sh
python3 deploy/models.py /path/to/tts
```

The script verifies upstream file hashes and keeps the first predefined voice, Alba. Set `MODELS` to
the directory for local testing. After changing models, bump the cache version in `src/packs.js`.

The models are the [Alias-Alias 3.3.0 INT8 export](https://huggingface.co/Alias-Alias/pocket-3-3-0-tts-onnx)
of Kyutai Pocket TTS under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). ONNX Runtime
Web runs in a dedicated worker with one language loaded at a time.

### Why WASM and not WebGPU

Measured on December 19, 2026 with Playwright on Linux, three short greetings per language:

| Backend | Median warm inference |
| --- | --- |
| WASM, Chromium 160 | 747 ms |
| WASM, WebKit 27.2 | 701 ms |
| WebGPU, Chromium, NVIDIA (English) | 8.68 to 10.19 s |

WebGPU was over ten times slower and WebKit exposed no GPU adapter, so the app uses
single-threaded WASM. These are desktop numbers. Memory limits, playback and haptics on a real
iPhone need testing on the device.
