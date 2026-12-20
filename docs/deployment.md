# Deployment

[Back to README](../README.md)

Every push to `main` builds a Docker image of that exact commit, publishes it to GHCR and deploys it
to the VPS. The workflow can also be started manually.

## Host setup

1. Install `deploy/compose.yml` and `deploy/deploy.sh` on the host.
2. Restrict the dedicated deploy SSH key to that script.
3. Keep the environment file private. Set a unique `BETTER_AUTH_SECRET` and a sending-only
   `RESEND_API_KEY` for the verified sender `login@quizly.at`.
4. Mount the persistent data directory for UID 1000. The database is `/data/quizly.sqlite`.
5. Populate `./tts` with the voice models. Compose mounts it at `/models`.
6. Let Caddy serve `https://quizly.at` and proxy to loopback port 3038, without an extra
   authentication gate.

The production origin and passkey relying party default to `quizly.at`.

`TRUST_PROXY=1` makes the server use the last entry of `X-Forwarded-For` as the client IP for rate
limits. This is only safe while Caddy is the only way to reach the app and appends that entry itself.

## Backups and rollback

Keep the SQLite volume and take consistent SQLite backups. To roll back, deploy an earlier revision
with its environment file and Compose.

The previous `quizlet.sqlite` from before the move to Better Auth is kept offline for rollback. There
is no account import, and browser storage does not carry over between origins.
