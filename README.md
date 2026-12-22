# Quizly

A flashcard web app with offline sync and on-device text-to-speech. It runs at
[quizly.at](https://quizly.at) and can be installed as a PWA on mobile.

<p align="center">
  <img src="docs/set-overview.png" alt="A study set with flashcard preview and study modes" height="420" />
  <img src="docs/learn.png" alt="A multiple choice question in Learn mode" height="420" />
</p>

Guests can try the Italian example, create sets and folders, and study without
an account. Guest work is stored in this browser's IndexedDB. Clearing site data
deletes it. Sign in from Settings for sharing and sync. In the account library,
choose **Copy guest sets to account** to copy saved sets, folders and study progress
privately. Guest originals and unfinished drafts stay in the browser.

## Quizly extension for Chrome

<p align="center">
  <img src="docs/quizly-extension.png" width="340" alt="Quizly Chrome extension after syncing 8 folders and 42 sets, with options to sync again, open Quizly or export JSON" />
</p>

[Download Quizly.zip from GitHub Releases](https://github.com/MartinReisinger/quizly/releases/latest/download/Quizly.zip) to export your Quizlet sets and folders or sync them to Quizly.

**Disclaimer**

Quizly is an independent project with no affiliation to Quizlet. By using this extension, you are responsible for reviewing and complying with [Quizlet’s Terms of Service](https://quizlet.com/tos). Use of this extension is at your own discretion and risk. We cannot guarantee that its use will have no impact on your Quizlet account.

1. Unzip the file and keep the **Quizly** folder on your computer.
2. Open `chrome://extensions` in desktop Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the **Quizly** folder containing `manifest.json`.
4. Sign in to Quizlet, open any Quizlet page, and select **Quizly** from Chrome’s extensions menu.

For updates, replace the files in the same folder and click **Reload** on the Quizly card.
See the [extension guide](tools/quizlet-exporter/README.md) for sync and JSON export.

## Reason for making it

I do not want to pay like 45 € (a year) just to learn index cards without ads in an app on my phone.

## Features

- Flashcards with spaced repetition and a multiple choice mode
- Offline-first with IndexedDB and sync across devices
- On-device text-to-speech in seven languages (Kyutai Pocket TTS on ONNX Runtime Web)
- Sign-in with passkeys or passwords (Better Auth)
- Sharing by link or in public search
- CSV and TSV import and export
- [Quizlet sync and library import/export](docs/quizlet-sync.md)
- German and English

## Stack

### App

[![Vue 3](https://img.shields.io/badge/Vue%203-35495E?style=flat&logo=vuedotjs&logoColor=4FC08D)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-35495E?style=flat&logo=vite&logoColor=646CFF)](https://vite.dev/)
[![ONNX Runtime Web](https://img.shields.io/badge/ONNX%20Runtime%20Web-35495E?style=flat&logo=onnx&logoColor=white)](https://onnxruntime.ai/)
[![Kyutai Pocket TTS](https://img.shields.io/badge/Kyutai%20Pocket%20TTS-35495E?style=flat&logo=huggingface&logoColor=FFD21E)](https://github.com/kyutai-labs/pocket-tts)
[![Lucide](https://img.shields.io/badge/Lucide-35495E?style=flat&logo=lucide&logoColor=F56565)](https://lucide.dev/)

### Server

[![Node.js 24](https://img.shields.io/badge/Node.js%2024-35495E?style=flat&logo=nodedotjs&logoColor=5FA04E)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-35495E?style=flat&logo=sqlite&logoColor=74C0FC)](https://nodejs.org/api/sqlite.html)
[![Better Auth](https://img.shields.io/badge/Better%20Auth-35495E?style=flat&logo=betterauth&logoColor=white)](https://www.better-auth.com/)
[![Resend](https://img.shields.io/badge/Resend-35495E?style=flat&logo=resend&logoColor=white)](https://resend.com/)

### Deployment

[![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-35495E?style=flat&logo=githubactions&logoColor=2088FF)](https://github.com/MartinReisinger/quizly/actions)
[![Docker](https://img.shields.io/badge/Docker-35495E?style=flat&logo=docker&logoColor=2496ED)](https://www.docker.com/)
[![Caddy](https://img.shields.io/badge/Caddy-35495E?style=flat&logo=caddy&logoColor=1F88C0)](https://caddyserver.com/)

## Develop locally

Requires Node.js 24 and pnpm 11.6.0. Copy `.env.example` to `.env` and set a secret and a Resend
API key.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

The app runs on http://localhost:3000. `pnpm verify` runs the tests and the build. Voices need the
model files, see [development](docs/development.md#voice-models).

## Documentation

- [App behavior](docs/app.md): study modes, sharing, sync and voices
- [Accounts and privacy](docs/accounts.md): authentication, usernames and data deletion
- [Development](docs/development.md): environment variables, code layout and voice models
- [Deployment](docs/deployment.md): production setup and rollback

## Search indexing

The sitemap lists only the homepage. Shared set links use fragments and are omitted.
Keep the initial HTML, social metadata and structured data in `index.html` consistent
with the app.

## Contributing

Open an [issue](https://github.com/MartinReisinger/quizly/issues) for bugs. Keep pull requests
focused and run `pnpm verify` before submitting.

## License

[![License: MIT](https://img.shields.io/badge/License-MIT-97CA00?style=flat)](LICENSE)

Copyright 2026 Martin Reisinger. The voice models are licensed separately under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), see [development](docs/development.md#voice-models).
