# syntax=docker/dockerfile:1
# Standalone image for the Atomc Chickens API (blog, gallery, admin login). Build context: server/
#   docker build -t atomcchickens-api ./server
#
# Node 24 runs the TypeScript sources directly, so there is no compile step.
# The image holds no website: pair it with the web image (or any reverse proxy) for that.

# ── 1. Production dependencies ───────────────────────────────────────────────
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ── 2. Runtime ───────────────────────────────────────────────────────────────
FROM node:24-slim
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY migrations ./migrations
COPY seed ./seed
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint
# Strip any Windows line endings so the script runs even from a CRLF checkout.
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint \
 && chmod +x /usr/local/bin/docker-entrypoint \
 && mkdir -p /data && chown node:node /data
# Starts as root only to fix volume ownership, then drops to the "node" user (see the entrypoint).
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint"]
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.ts"]
