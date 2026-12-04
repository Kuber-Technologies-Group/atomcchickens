#!/bin/sh
# Makes the data volume usable whatever owner the host gives it, then runs the app as the
# unprivileged "node" user. Many hosting platforms mount volumes owned by root.
set -e

DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR"

if [ "$(id -u)" = "0" ]; then
  # Only touch files with the wrong owner, so restarts stay fast as uploads grow.
  find "$DATA_DIR" ! -user node -exec chown node:node {} +
  exec setpriv --reuid=node --regid=node --init-groups -- "$@"
fi

if [ ! -w "$DATA_DIR" ]; then
  echo "ERROR: $DATA_DIR is not writable by user $(id -u). Mount a writable volume at $DATA_DIR." >&2
  exit 1
fi
exec "$@"
