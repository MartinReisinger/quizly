#!/bin/sh
set -eu

revision=${SSH_ORIGINAL_COMMAND:-}
case "$revision" in
  ''|*[!0-9a-f]*) echo 'Expected a Git commit SHA' >&2; exit 1 ;;
esac
test "${#revision}" -eq 40

cd /home/deploy/quizlet
umask 077
exec 9>.deploy.lock
flock -x 9

auth_dir=$(mktemp -d)
env_next=$(mktemp .env.next.XXXXXX)
trap 'rm -rf "$auth_dir"; rm -f "$env_next"' EXIT
IFS= read -r registry_token
printf '%s\n' "$registry_token" | docker --config "$auth_dir" login \
  ghcr.io -u martinreisinger --password-stdin
unset registry_token
sed '/^DEPLOY_COMMIT=/d' .env > "$env_next"
printf 'DEPLOY_COMMIT=%s\n' "$revision" >> "$env_next"

compose() {
  docker --config "$auth_dir" compose -p quizlet -f compose.yml "$@"
}
compose --env-file "$env_next" pull
if compose --env-file "$env_next" up -d --wait --wait-timeout 90; then
  cp -p .env .env.previous
  mv "$env_next" .env
  compose --env-file .env ps
else
  if grep -Eq '^DEPLOY_COMMIT=[a-f0-9]{40}$' .env; then
    compose --env-file .env up -d --wait --wait-timeout 90
  else
    compose --env-file "$env_next" stop
  fi
  exit 1
fi
