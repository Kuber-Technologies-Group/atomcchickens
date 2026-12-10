# syntax=docker/dockerfile:1

# ── 1. Build the React site ──────────────────────────────────────────────────
FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json \
     tailwind.config.ts postcss.config.js components.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# ── 2. Install server production dependencies ────────────────────────────────
FROM node:24-slim AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ── 3. Runtime ───────────────────────────────────────────────────────────────
FROM node:24-slim
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    STATIC_DIR=/app/web
WORKDIR /app/server
COPY --from=server-deps /app/server/node_modules ./node_modules
COPY server/package.json ./
COPY server/src ./src
COPY server/migrations ./migrations
COPY server/seed ./seed
COPY --from=web /app/dist /app/web
COPY server/docker-entrypoint.sh /usr/local/bin/docker-entrypoint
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
